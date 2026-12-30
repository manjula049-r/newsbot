import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { EditionSummary } from '../../shared/types';
import { api } from '../lib/api';
import Masthead from '../components/Masthead';
import Footer from '../components/Footer';
import { ErrorState } from '../components/States';
import { ArrowRight, CloseIcon, DownloadIcon, SearchIcon } from '../components/Icons';
import { formatLongDate, formatMediumDate, formatShortDate, formatTimeET, toRoman } from '../lib/format';

function ArchiveThumb({ summary }: { summary: EditionSummary }) {
  const [failed, setFailed] = useState(false);
  if (!summary.leadImage || failed) {
    return (
      <span className="archive-thumb archive-thumb--fallback">
        <span className="archive-thumb__masthead">The Daily Chronicle</span>
        <span>{formatMediumDate(summary.publicationDate)}</span>
      </span>
    );
  }
  return (
    <span className="archive-thumb">
      <img src={summary.leadImage} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </span>
  );
}

export default function ArchivePage() {
  const [editions, setEditions] = useState<EditionSummary[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    document.title = 'Previous Editions — The Daily Chronicle';
    return () => {
      document.title = 'The Daily Chronicle — Today’s Edition';
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    api
      .editions(60)
      .then((result) => {
        if (cancelled) return;
        setEditions(result.editions);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'The archive could not be loaded.');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return editions;
    return editions.filter((edition) => {
      const haystack = [
        edition.publicationDate,
        formatLongDate(edition.publicationDate),
        formatMediumDate(edition.publicationDate),
        edition.headline,
        edition.subheadline,
        ...edition.storyHeadlines,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [editions, query]);

  const totalStories = editions.reduce((sum, edition) => sum + edition.storyCount, 0);

  return (
    <div className="page-shell">
      <Masthead variant="compact" date={editions[0]?.publicationDate} />
      <main className="container archive-page">
        <header className="archive-hero">
          <div className="archive-hero__copy">
            <span className="eyebrow">The Archive · Previous Editions</span>
            <h1>
              Every edition,
              <br />
              kept in type.
            </h1>
            <p>
              One newspaper for every calendar day, preserved exactly as it was first set. Revisit the lead story,
              follow a continuing development, or read the front page from the morning it was published.
            </p>
          </div>
          <div className="archive-hero__aside" aria-label="Archive summary">
            <div className="archive-hero__stat">
              <strong>{editions.length || '—'}</strong>
              <span>Editions preserved</span>
            </div>
            <div className="archive-hero__stat">
              <strong>{totalStories || '—'}</strong>
              <span>Stories on file</span>
            </div>
            <p>Editions are never overwritten. Each publication date can hold only one edition.</p>
          </div>
        </header>

        <div className="archive-controls">
          <label className="archive-search">
            <SearchIcon size={17} />
            <span className="sr-only">Search editions by date or headline</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by date, headline or subject…"
            />
            {query ? (
              <button type="button" className="archive-search__clear" onClick={() => setQuery('')} aria-label="Clear search">
                <CloseIcon size={15} />
              </button>
            ) : null}
          </label>
          <span className="archive-count" aria-live="polite">
            {status === 'ready'
              ? query
                ? `${filtered.length} of ${editions.length} edition${editions.length === 1 ? '' : 's'}`
                : `${editions.length} edition${editions.length === 1 ? '' : 's'} in the archive`
              : 'Opening the archive…'}
          </span>
        </div>

        {status === 'loading' ? (
          <div className="archive-grid" aria-busy="true">
            {[0, 1, 2].map((item) => (
              <div className="archive-card archive-card--skeleton" key={item}>
                <div className="skeleton archive-card__skeleton-img" />
                <div className="archive-card__body">
                  <span className="skeleton skeleton--line skeleton--tiny" />
                  <span className="skeleton skeleton--line skeleton--title skeleton--w80" />
                  <span className="skeleton skeleton--line skeleton--title skeleton--w60" />
                  <span className="skeleton skeleton--line" />
                  <span className="skeleton skeleton--line skeleton--w70" />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {status === 'error' ? (
          <ErrorState title="The archive could not be opened" message={error} onRetry={() => setReload((n) => n + 1)} homeLink={false} />
        ) : null}

        {status === 'ready' && filtered.length === 0 ? (
          <div className="empty-state">
            <span className="eyebrow">No matches</span>
            <h2>No edition matches “{query}”.</h2>
            <p>Try a date such as “December 28”, a name, or a subject like “nor’easter” or “Nvidia”.</p>
            <button type="button" className="btn btn--primary" onClick={() => setQuery('')}>
              Show every edition
            </button>
          </div>
        ) : null}

        {status === 'ready' && filtered.length > 0 ? (
          <div className="archive-grid">
            {filtered.map((edition, index) => {
              const isLatest = !query && index === 0;
              return (
                <article className="archive-card" key={edition.id}>
                  <Link to={`/edition/${edition.publicationDate}`} className="archive-card__media" aria-label={`Open edition from ${formatMediumDate(edition.publicationDate)}`}>
                    <ArchiveThumb summary={edition} />
                    <span className="archive-card__date">{formatShortDate(edition.publicationDate)}</span>
                    {isLatest ? <span className="archive-card__latest">Latest Edition</span> : null}
                  </Link>
                  <div className="archive-card__body">
                    <div className="archive-card__meta">
                      <span>{formatLongDate(edition.publicationDate)}</span>
                      <span>
                        Vol. {toRoman(1)}, No. {edition.issue}
                      </span>
                    </div>
                    <h2 className="archive-card__headline">
                      <Link to={`/edition/${edition.publicationDate}`}>{edition.headline}</Link>
                    </h2>
                    <p className="archive-card__summary">{edition.leadSummary || edition.subheadline}</p>
                    <div className="archive-card__inside">
                      <span className="eyebrow">Inside</span>
                      <ul>
                        {edition.storyHeadlines.slice(0, 4).map((headline) => (
                          <li key={headline}>{headline}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="archive-card__footer">
                      <span className="archive-card__facts">
                        {edition.storyCount} stories · {formatTimeET(edition.publishedAt)} · Page 1
                      </span>
                      <span className="archive-card__actions">
                        <a
                          href={`/api/editions/${edition.publicationDate}/pdf?download=1`}
                          className="icon-link"
                          title="Download PDF edition"
                          aria-label={`Download PDF of ${formatMediumDate(edition.publicationDate)} edition`}
                        >
                          <DownloadIcon size={15} /> PDF
                        </a>
                        <Link to={`/edition/${edition.publicationDate}`} className="continue-link continue-link--small">
                          Open edition <ArrowRight size={14} />
                        </Link>
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}

        <div className="archive-note">
          <div>
            <span className="eyebrow">A note on the record</span>
            <p>
              Each edition is dated by its US Eastern publication calendar and locked once published. The archive
              keeps every front page, source list and correction history indefinitely, so readers can always trace
              what was known on the morning they read it.
            </p>
          </div>
          <div className="archive-note__actions">
            <Link to="/" className="btn btn--primary">
              Read Today’s Paper <ArrowRight size={14} />
            </Link>
            <Link to="/newsroom" className="btn">
              Inside the Newsroom
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
