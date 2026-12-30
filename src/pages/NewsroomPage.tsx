import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AgentRun, AgentStage, Edition, NewsroomResponse } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import Masthead from '../components/Masthead';
import Footer from '../components/Footer';
import { ErrorState } from '../components/States';
import {
  ArrowRight,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  DownloadIcon,
  NewsroomIcon,
  RefreshIcon,
  ShieldIcon,
  SparkIcon,
} from '../components/Icons';
import {
  formatDateTimeLong,
  formatDuration,
  formatMediumDate,
  formatRelative,
  formatTimeET,
  pdfPath,
} from '../lib/format';

const PIPELINE: Array<{
  stage: AgentStage;
  label: string;
  agent: string;
  blurb: string;
}> = [
  { stage: 'trigger', label: 'Scheduler', agent: 'Daily Scheduler', blurb: 'Detects the new US calendar date and checks for an existing edition.' },
  { stage: 'discover', label: 'Discovery', agent: 'News Research Agent', blurb: 'Scans credible wires, newspapers and broadcasters for the current cycle.' },
  { stage: 'select', label: 'Selection', agent: 'News Research Agent', blurb: 'Clusters duplicate coverage, scores newsworthiness and chooses six distinct stories.' },
  { stage: 'research', label: 'Research', agent: 'News Research Agent', blurb: 'Fetches and reads multiple source articles for each selected story.' },
  { stage: 'write', label: 'Writing', agent: 'Journalist Agent', blurb: 'Writes six newspaper-style articles grounded only in the reporting file.' },
  { stage: 'factcheck', label: 'Fact-Check', agent: 'Fact-Check Desk', blurb: 'Checks every claim and quotation; sends flawed drafts back for revision.' },
  { stage: 'visuals', label: 'Visuals', agent: 'Visual Editor Agent', blurb: 'Creates one relevant, clearly labeled visual for each story.' },
  { stage: 'compose', label: 'Composition', agent: 'Newspaper Designer Agent', blurb: 'Validates content and sets the broadsheet front page and PDF.' },
  { stage: 'publish', label: 'Publication', agent: 'Chief Editor / Orchestrator', blurb: 'Locks the date, publishes the edition and writes the archive record.' },
];

function latestRunsByStage(runs: AgentRun[]): Map<AgentStage, AgentRun> {
  const map = new Map<AgentStage, AgentRun>();
  const sorted = [...runs].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  for (const run of sorted) {
    if (!map.has(run.stage)) map.set(run.stage, run);
  }
  return map;
}

function formatScheduleClock(publishAt: string): string {
  const [hourRaw, minuteRaw] = publishAt.split(':');
  const hour = Number(hourRaw);
  const minute = minuteRaw ?? '00';
  if (!Number.isFinite(hour)) return publishAt;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${minute} ${suffix}`;
}

function runStatusFor(run: AgentRun | undefined): 'success' | 'failed' | 'running' | 'pending' {
  if (!run) return 'pending';
  if (run.status === 'success' || run.status === 'skipped') return 'success';
  if (run.status === 'failed') return 'failed';
  return 'running';
}

function runStatusLabel(run: AgentRun | undefined): string {
  if (!run) return 'Waiting';
  if (run.status === 'success') return 'Complete';
  if (run.status === 'skipped') return 'Checkpoint restored';
  if (run.status === 'failed') return 'Failed';
  return 'Running';
}

function PrettyJson({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="run-empty">No data recorded</span>;
  return <pre>{JSON.stringify(value, null, 2)}</pre>;
}

function EditionStatusPill({ edition }: { edition: Edition }) {
  return (
    <span className={`pill pill--${edition.status}`}>
      <span className="pill__dot" aria-hidden="true" />
      {edition.status}
    </span>
  );
}

export default function NewsroomPage() {
  const [data, setData] = useState<NewsroomResponse | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [genEdition, setGenEdition] = useState<Edition | null>(null);
  const [date, setDate] = useState('');
  const [force, setForce] = useState(false);
  const [adminToken, setAdminToken] = useState(() => {
    try {
      return window.sessionStorage.getItem('chronicle-admin-token') ?? '';
    } catch {
      return '';
    }
  });
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0);
  const scheduleDateRef = useRef('');

  const loadNewsroom = useCallback(async (initial = false, silent = false) => {
    if (initial) setStatus('loading');
    else if (!silent) setRefreshing(true);
    try {
      const result = await api.newsroom();
      const previousScheduleDate = scheduleDateRef.current;
      scheduleDateRef.current = result.schedule.editionDate;
      setData(result);
      setStatus('ready');
      setLoadError('');
      setSelectedId((current) => {
        if (current) return current;
        return result.editions[0]?.id ?? '';
      });
      setDate((current) => {
        // Follow the publication date automatically when the calendar day rolls over,
        // unless the editor has deliberately picked another date to commission.
        if (!current || current === previousScheduleDate) return result.schedule.editionDate;
        return current;
      });
    } catch (error) {
      if (initial) {
        setLoadError(error instanceof Error ? error.message : 'The newsroom could not be loaded.');
        setStatus('error');
      } else if (!silent) {
        setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Could not refresh the newsroom.' });
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Inside the Newsroom — The Daily Chronicle';
    void loadNewsroom(true);
    return () => {
      document.title = 'The Daily Chronicle — Today’s Edition';
    };
  }, [loadNewsroom]);

  // Keep relative times and schedule countdowns fresh.
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Poll the desk in the background so the edition date rolls over on its own at the
  // start of each new publication day — no manual page refresh or "Refresh desk" click.
  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === 'visible') void loadNewsroom(false, true);
    };
    const timer = window.setInterval(poll, 60_000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [loadNewsroom]);

  // While an edition is generating, poll the agent trace so the pipeline advances live.
  useEffect(() => {
    if (!generating) return undefined;
    const timer = window.setInterval(() => {
      void loadNewsroom(false, true);
    }, 9_000);
    return () => window.clearInterval(timer);
  }, [generating, loadNewsroom]);

  useEffect(() => {
    try {
      if (adminToken) window.sessionStorage.setItem('chronicle-admin-token', adminToken);
      else window.sessionStorage.removeItem('chronicle-admin-token');
    } catch {
      // sessionStorage may be unavailable in hardened browsers; the token still works for this page view.
    }
  }, [adminToken]);

  const selectedEdition = useMemo<Edition | null>(() => {
    if (!genEdition && !data) return null;
    if (genEdition && genEdition.id === selectedId) return genEdition;
    const summary = data?.editions.find((edition) => edition.id === selectedId) ?? data?.editions[0];
    if (summary) {
      return {
        id: summary.id,
        publicationDate: summary.publicationDate,
        timezone: summary.timezone,
        status: summary.status,
        volume: summary.volume,
        issue: summary.issue,
        headline: summary.headline,
        subheadline: summary.subheadline,
        editorNote: '',
        trigger: 'scheduled',
        model: null,
        generationMs: null,
        publishedAt: summary.publishedAt,
        createdAt: summary.updatedAt,
        updatedAt: summary.updatedAt,
        error: null,
        stories: [],
        layout: null,
        runs: [],
      };
    }
    return genEdition ?? null;
  }, [data, genEdition, selectedId]);

  const runsForEdition = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const combined: AgentRun[] = [];
    for (const run of [...(selectedEdition?.runs ?? []), ...data.latestRuns]) {
      if (run.editionId !== selectedId) continue;
      if (seen.has(run.id)) continue;
      seen.add(run.id);
      combined.push(run);
    }
    return combined.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [data, selectedEdition, selectedId]);

  const stageMap = useMemo(() => latestRunsByStage(runsForEdition), [runsForEdition]);
  const completedStages = PIPELINE.filter((step) => {
    const statusValue = runStatusFor(stageMap.get(step.stage));
    return statusValue === 'success';
  }).length;
  const failedStage = PIPELINE.find((step) => runStatusFor(stageMap.get(step.stage)) === 'failed');

  const handleGenerate = async (event?: FormEvent, options?: { force?: boolean; retry?: boolean }) => {
    event?.preventDefault();
    if (!data || generating) return;
    const targetDate = date || data.schedule.editionDate;
    const useForce = options?.force ?? force;
    setGenerating(true);
    setMessage({
      type: 'info',
      text: options?.retry
        ? `Resuming the ${formatMediumDate(targetDate)} edition from its last successful checkpoint…`
        : `The newsroom is producing the ${formatMediumDate(targetDate)} edition. Live research and AI review can take several minutes; this page will update as agents report in.`,
    });
    setSelectedId(`ed-${targetDate}`);
    try {
      const result = options?.retry
        ? await api.generate({ date: targetDate, force: false, trigger: 'manual-retry' }, adminToken || undefined)
        : await api.generate({ date: targetDate, force: useForce, trigger: 'manual' }, adminToken || undefined);
      setGenEdition(result.edition);
      setSelectedId(result.edition.id);
      setDate(result.edition.publicationDate);
      setForce(false);
      setMessage({
        type: result.duplicate ? 'info' : 'success',
        text: result.duplicate
          ? `${result.message} Nothing was overwritten.`
          : `${result.message} ${result.edition.stories.length} stories, ${result.edition.sourceCount ?? 0} cited sources.`,
      });
      await loadNewsroom(false);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.edition) {
          setGenEdition(error.edition);
          setSelectedId(error.edition.id);
          setDate(error.edition.publicationDate);
        }
        const hint =
          error.status === 401
            ? ' Enter the configured admin token and try again.'
            : error.status === 400
              ? ''
              : ' The completed stages were saved; use “Retry from checkpoint” to resume.';
        setMessage({
          type: error.status === 409 ? 'info' : 'error',
          text: error.code === 'GENERATION' ? `${error.message}${hint}` : `${error.message}${hint}`,
        });
        await loadNewsroom(false);
      } else {
        setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Generation failed unexpectedly.' });
      }
    } finally {
      setGenerating(false);
    }
  };

  if (status === 'loading') {
    return (
      <div className="page-shell">
        <Masthead variant="compact" />
        <main className="container newsroom-page">
          <div className="newsroom-loading" aria-busy="true" aria-live="polite">
            <span className="eyebrow">Inside the Newsroom</span>
            <h1>The presses are warming up…</h1>
            <div className="newsroom-loading__bar">
              <span />
            </div>
            <p>Loading the production schedule, agents and edition ledger.</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (status === 'error' || !data) {
    return (
      <div className="page-shell">
        <Masthead variant="compact" />
        <main className="container">
          <div className="standalone-message">
            <ErrorState title="The newsroom could not be opened" message={loadError} onRetry={() => void loadNewsroom(true)} />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { schedule, config, stats } = data;
  const selectedDateValue = selectedEdition?.publicationDate ?? '';
  const nextRunRelative = formatRelative(schedule.nextRunAt);
  const sessionEditionIds = new Set(data.editions.map((edition) => edition.id));
  const targetIsProducing = generating && selectedId === `ed-${date || schedule.editionDate}`;

  return (
    <div className="page-shell newsroom-shell">
      <Masthead variant="compact" date={schedule.editionDate} />
      <main className="container newsroom-page">
        <header className="newsroom-hero" data-tick={tick}>
          <div className="newsroom-hero__copy">
            <span className="eyebrow">Inside the Newsroom · Production Desk</span>
            <h1>
              One page every morning.
              <br />
              Six agents behind it.
            </h1>
            <p>
              The Daily Chronicle is produced by an automated newsroom. A date-change scheduler wakes the chief
              editor; a researcher finds and ranks the day’s news; a journalist writes; a fact-check desk reviews;
              a visual editor makes the pictures; a designer sets the page. Readers only see the finished newspaper —{' '}
              <Link to="/">this is the work behind it</Link>.
            </p>
          </div>
          <div className="newsroom-hero__live">
            <span className={`live-badge ${schedule.schedulerEnabled ? 'live-badge--on' : ''}`}>
              <span className="live-badge__dot" aria-hidden="true" />
              {schedule.schedulerEnabled ? 'Scheduler live' : 'Scheduler paused'}
            </span>
            <span className="newsroom-hero__next">
              Next edition <strong>{schedule.nextRunLabel}</strong> · {nextRunRelative}
            </span>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => void loadNewsroom(false)} disabled={refreshing}>
              <RefreshIcon size={13} className={refreshing ? 'spin' : undefined} /> {refreshing ? 'Refreshing…' : 'Refresh desk'}
            </button>
          </div>
        </header>

        <section className="newsroom-cards" aria-label="Newsroom status">
          <article className="desk-card">
            <div className="desk-card__head">
              <span className="desk-card__icon">
                <CalendarIcon size={17} />
              </span>
              <h2>Publication Schedule</h2>
            </div>
            <dl className="desk-list">
              <div>
                <dt>Edition date</dt>
                <dd>{formatMediumDate(schedule.editionDate)}</dd>
              </div>
              <div>
                <dt>Publication time</dt>
                <dd>
                  {formatScheduleClock(schedule.publishAt)} · {schedule.timezone}
                </dd>
              </div>
              <div>
                <dt>Next scheduled run</dt>
                <dd>{schedule.nextRunLabel}</dd>
              </div>
              <div>
                <dt>Calendar trigger</dt>
                <dd>New US Eastern calendar date · DST-safe (never a 24-hour timer)</dd>
              </div>
            </dl>
            <p className="desk-card__note">
              {schedule.lastResult ??
                'The scheduler checks the calendar date every 30 seconds and catches up automatically after any restart.'}
            </p>
          </article>

          <article className="desk-card">
            <div className="desk-card__head">
              <span className="desk-card__icon">
                <SparkIcon size={17} />
              </span>
              <h2>Newsroom Providers</h2>
            </div>
            <dl className="desk-list">
              <div>
                <dt>Researcher</dt>
                <dd>
                  {config.discovery.rssFeeds} RSS feeds
                  {config.discovery.extraProviders.length > 0 ? ` + ${config.discovery.extraProviders.join(' + ')}` : ''}
                </dd>
              </div>
              <div>
                <dt>Journalist &amp; fact-check</dt>
                <dd>
                  {config.llm.configured ? `${config.llm.provider} · ${config.llm.model}` : 'Extractive fallback (no LLM key)'}
                </dd>
              </div>
              <div>
                <dt>Visual editor</dt>
                <dd>
                  {config.images.configured
                    ? `${config.images.provider} · ${config.images.model}`
                    : 'Coded editorial illustrations (no image key)'}
                </dd>
              </div>
              <div>
                <dt>Access control</dt>
                <dd>
                  {config.adminProtected ? 'Admin token required for generation' : 'Local open mode'} ·{' '}
                  {config.cronProtected ? 'cron secret required' : 'cron open'}
                </dd>
              </div>
            </dl>
            <p className="desk-card__note">
              Provider keys stay on the server. Nothing in this page contains a credential or calls a model directly.
            </p>
          </article>

          <article className="desk-card">
            <div className="desk-card__head">
              <span className="desk-card__icon">
                <ShieldIcon size={17} />
              </span>
              <h2>Edition Ledger</h2>
            </div>
            <div className="ledger-stats">
              <div>
                <strong>{stats.editions}</strong>
                <span>Editions</span>
              </div>
              <div>
                <strong>{stats.stories}</strong>
                <span>Stories</span>
              </div>
              <div>
                <strong>{stats.sources}</strong>
                <span>Source citations</span>
              </div>
              <div>
                <strong>{stats.images}</strong>
                <span>Labeled visuals</span>
              </div>
            </div>
            <ul className="ledger-rules">
              <li>
                <CheckIcon size={14} /> One edition per publication date — enforced by a unique database key
              </li>
              <li>
                <CheckIcon size={14} /> Incomplete editions can never be published
              </li>
              <li>
                <CheckIcon size={14} /> Failed stages resume from their last saved checkpoint
              </li>
            </ul>
          </article>
        </section>

        <section className="produce-panel" aria-labelledby="produce-heading">
          <div className="produce-panel__intro">
            <span className="eyebrow">Manual Assignment</span>
            <h2 id="produce-heading">Commission an edition</h2>
            <p>
              For backfills, retries and tests. In normal operation the <strong>Daily Scheduler</strong> starts this
              same workflow automatically at the first moment of each new US Eastern calendar date.
            </p>
            <ul className="produce-facts">
              <li>
                <strong>Current edition date:</strong> {formatMediumDate(schedule.editionDate)}
              </li>
              <li>
                <strong>Duplicate protection:</strong> a published date is returned untouched
              </li>
              <li>
                <strong>No future editions:</strong> dates after {formatMediumDate(schedule.editionDate)} are rejected
              </li>
            </ul>
          </div>

          <form className="produce-form" onSubmit={(event) => void handleGenerate(event)}>
            <div className="form-row">
              <label htmlFor="edition-date">Publication date</label>
              <input
                id="edition-date"
                type="date"
                value={date}
                max={schedule.editionDate}
                onChange={(event) => setDate(event.target.value)}
                disabled={generating}
                required
              />
            </div>
            {data.config.adminProtected || adminToken ? (
              <div className="form-row">
                <label htmlFor="admin-token">Admin token</label>
                <input
                  id="admin-token"
                  type="password"
                  value={adminToken}
                  onChange={(event) => setAdminToken(event.target.value)}
                  placeholder="Required to commission an edition"
                  autoComplete="off"
                  disabled={generating}
                />
              </div>
            ) : (
              <p className="form-hint">
                No <code>ADMIN_TOKEN</code> is configured, so commissioning is open on this local newsroom. Set one in{' '}
                <code>.env</code> before exposing the server to a network.
              </p>
            )}
            <label className="form-check">
              <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} disabled={generating} />
              <span>
                Start over, ignoring saved checkpoints <em>(never overwrites a published edition)</em>
              </span>
            </label>
            <button type="submit" className="btn btn--accent produce-submit" disabled={generating || !date}>
              {generating ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Producing edition…
                </>
              ) : (
                <>
                  <NewsroomIcon size={15} /> {force ? 'Rebuild edition' : 'Produce edition'}
                </>
              )}
            </button>
            <p className="form-footnote">
              Runs the full eight-stage workflow. With live providers this can take several minutes; the trace below
              updates as each agent completes.
            </p>
          </form>
        </section>

        {message ? (
          <div className={`notice notice--${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
            <div className="notice__body">
              {message.type === 'info' && generating ? <span className="spinner spinner--dark" aria-hidden="true" /> : null}
              <p>{message.text}</p>
            </div>
            {message.type === 'error' && selectedEdition?.status === 'failed' ? (
              <button type="button" className="btn btn--small" onClick={() => void handleGenerate(undefined, { retry: true })} disabled={generating}>
                <RefreshIcon size={13} /> Retry from checkpoint
              </button>
            ) : null}
          </div>
        ) : null}

        {generating ? (
          <div className="producing-banner" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <div>
              <strong>The newsroom is at work.</strong>
              <span>
                {completedStages} of {PIPELINE.length} stages complete{targetIsProducing ? ' for this edition' : ''}. Keep
                this tab open; the pipeline and trace below refresh automatically.
              </span>
            </div>
          </div>
        ) : null}

        <section className="trace-section" aria-labelledby="trace-heading">
          <div className="section-heading">
            <h2 id="trace-heading">The Press Run</h2>
            <div className="trace-select">
              <label htmlFor="trace-edition">Agent trace for</label>
              <select
                id="trace-edition"
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
                disabled={generating}
              >
                {genEdition && !sessionEditionIds.has(genEdition.id) ? (
                  <option value={genEdition.id}>
                    {formatMediumDate(genEdition.publicationDate)} — {genEdition.status} (not published)
                  </option>
                ) : null}
                {data.editions.map((edition) => (
                  <option key={edition.id} value={edition.id}>
                    {formatMediumDate(edition.publicationDate)} — {edition.storyCount} stories
                  </option>
                ))}
                {generating && !data.editions.some((edition) => edition.id === `ed-${date}`) && selectedId === `ed-${date}` ? (
                  <option value={selectedId}>{formatMediumDate(date)} — in production</option>
                ) : null}
              </select>
            </div>
          </div>

          <div className="trace-summary">
            <div>
              <span className="eyebrow">Selected run</span>
              <strong>
                {selectedEdition ? formatMediumDate(selectedEdition.publicationDate) : selectedDateValue ? formatMediumDate(selectedDateValue) : 'Edition'}
              </strong>
              <span className="trace-summary__sub">
                {selectedEdition ? selectedEdition.headline : 'Awaiting the first agent report…'}
              </span>
            </div>
            <div className="trace-summary__status">
              {selectedEdition ? <EditionStatusPill edition={selectedEdition} /> : <span className="pill pill--generating"><span className="pill__dot" />generating</span>}
              <span>
                {completedStages} of {PIPELINE.length} stages complete
              </span>
              {selectedEdition?.generationMs ? <span>Last full run {formatDuration(selectedEdition.generationMs)}</span> : null}
              {failedStage ? <span className="trace-summary__failed">Failed at: {failedStage.label}</span> : null}
            </div>
          </div>

          <ol className="stepper" aria-label="Agent pipeline">
            {PIPELINE.map((step, index) => {
              const run = stageMap.get(step.stage);
              const runStatus = runStatusFor(run);
              const agentForStage = run?.agentName ?? step.agent;
              return (
                <li key={step.stage} className={`step step--${runStatus}`}>
                  <div className="step__top">
                    <span className="step__num" aria-hidden="true">
                      {runStatus === 'success' ? <CheckIcon size={13} /> : runStatus === 'failed' ? '!' : String(index + 1).padStart(2, '0')}
                    </span>
                    <span className={`step__state step__state--${runStatus}`}>{runStatus === 'success' ? runStatusLabel(run) : runStatus === 'running' ? 'Running' : runStatus === 'failed' ? 'Failed' : 'Waiting'}</span>
                  </div>
                  <strong className="step__label">{step.label}</strong>
                  <span className="step__agent">{agentForStage}</span>
                  <p className="step__blurb">{run?.error ?? step.blurb}</p>
                  <span className="step__time">
                    {run ? `${formatDuration(run.durationMs)} · ${formatRelative(run.completedAt ?? run.startedAt)}` : 'Not started'}
                    {run && run.attempt > 1 ? ` · attempt ${run.attempt}` : ''}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="runs-panel">
            <div className="runs-panel__head">
              <div>
                <h3>Agent Activity Log</h3>
                <p>Every handoff, input summary, output summary and failure is recorded for traceability.</p>
              </div>
              <span className="runs-count">
                {runsForEdition.length} run{runsForEdition.length === 1 ? '' : 's'} recorded
              </span>
            </div>
            {runsForEdition.length === 0 ? (
              <div className="runs-empty">
                <p>No agent runs are recorded for this date yet. Commission the edition above to start the press run.</p>
              </div>
            ) : (
              <div className="runs-list">
                {runsForEdition.map((run) => (
                  <details key={run.id} className={`run-card run-card--${run.status}`}>
                    <summary className="run-card__summary">
                      <span className={`run-dot run-dot--${run.status}`} aria-hidden="true" />
                      <span className="run-card__main">
                        <strong>{run.agentName}</strong>
                        <span className="run-card__stage">
                          {run.stage} · attempt {run.attempt}
                        </span>
                      </span>
                      <span className={`run-status run-status--${run.status}`}>{run.status}</span>
                      <span className="run-card__time">
                        <ClockIcon size={13} /> {run.completedAt ? formatDateTimeLong(run.completedAt, schedule.timezone) : 'in progress'}
                      </span>
                      <span className="run-card__duration">{formatDuration(run.durationMs)}</span>
                      <span className="run-card__chevron" aria-hidden="true">
                        <ChevronDownIcon size={15} />
                      </span>
                    </summary>
                    <div className="run-card__body">
                      {run.error ? (
                        <div className="run-error">
                          <strong>Failure</strong>
                          <p>{run.error}</p>
                        </div>
                      ) : null}
                      <div className="run-io">
                        <div>
                          <h4>Input</h4>
                          <PrettyJson value={run.input} />
                        </div>
                        <div>
                          <h4>Output</h4>
                          <PrettyJson value={run.output} />
                        </div>
                      </div>
                      <p className="run-meta">
                        Run {run.id} · started {formatDateTimeLong(run.startedAt, schedule.timezone)} · {formatDuration(run.durationMs)}
                      </p>
                    </div>
                  </details>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="ledger-section" aria-labelledby="ledger-heading">
          <div className="section-heading">
            <h2 id="ledger-heading">Published Editions</h2>
            <span className="section-meta">{data.editions.length} in the archive · newest first</span>
          </div>
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Lead story</th>
                  <th scope="col">Status</th>
                  <th scope="col">Stories</th>
                  <th scope="col">Published</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.editions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="ledger-table__empty">
                      No editions have been published yet.
                    </td>
                  </tr>
                ) : (
                  data.editions.map((edition) => (
                    <tr key={edition.id}>
                      <td data-label="Date">
                        <Link to={`/edition/${edition.publicationDate}`} className="ledger-date">
                          {formatMediumDate(edition.publicationDate)}
                        </Link>
                      </td>
                      <td data-label="Lead story" className="ledger-headline">
                        {edition.headline}
                      </td>
                      <td data-label="Status">
                        <span className="pill pill--published">
                          <span className="pill__dot" /> published
                        </span>
                      </td>
                      <td data-label="Stories">{edition.storyCount}</td>
                      <td data-label="Published">{formatTimeET(edition.publishedAt, edition.timezone)}</td>
                      <td className="ledger-actions">
                        <Link to={`/edition/${edition.publicationDate}`} className="icon-link">
                          Read <ArrowRight size={13} />
                        </Link>
                        <a href={pdfPath(edition.publicationDate, true)} className="icon-link" title="Download PDF">
                          <DownloadIcon size={13} /> PDF
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="newsroom-footnote">
          <ShieldIcon size={14} /> This desk exposes production metadata only. Provider credentials are never sent to the
          browser, and readers of the newspaper never see an agent trace unless they visit this page.
        </p>
      </main>
      <Footer />
    </div>
  );
}
