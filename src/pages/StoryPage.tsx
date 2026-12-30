import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ArticleBlock, StoryResponse } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import Masthead from '../components/Masthead';
import Footer from '../components/Footer';
import ArticleImage from '../components/ArticleImage';
import EditionActions from '../components/Toolbar';
import { ArticleSkeleton, ErrorState } from '../components/States';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckIcon,
  ClockIcon,
  LinkIcon,
  ShareIcon,
  ShieldIcon,
} from '../components/Icons';
import {
  formatDateTimeLong,
  formatLongDate,
  formatMediumDate,
  formatTimeET,
  pdfPath,
  shareLink,
  toRoman,
  uniquePublishers,
} from '../lib/format';

interface LoadState {
  status: 'loading' | 'ready' | 'error';
  data?: StoryResponse;
  error?: string;
  notFound?: boolean;
}

function useReadingProgress(enabled: boolean): number {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 0);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [enabled]);
  return progress;
}

function renderBlocks(blocks: ArticleBlock[]) {
  let seenParagraph = false;
  return blocks.map((block, index) => {
    if (block.type === 'paragraph') {
      const isLede = !seenParagraph;
      seenParagraph = true;
      return (
        <p key={index} className={isLede ? 'story-lede' : undefined}>
          {block.text}
        </p>
      );
    }
    if (block.type === 'subhead') {
      return <h2 key={index}>{block.text}</h2>;
    }
    if (block.type === 'quote') {
      return (
        <blockquote key={index} className="pullquote">
          <p>“{block.text}”</p>
          {block.attribution ? <cite>{block.attribution}</cite> : null}
        </blockquote>
      );
    }
    if (block.type === 'list') {
      return (
        <ul key={index} className="story-list">
          {(block.items ?? []).map((item, itemIndex) => (
            <li key={itemIndex}>{item}</li>
          ))}
        </ul>
      );
    }
    return null;
  });
}

export default function StoryPage() {
  const { storyId = '' } = useParams();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [loadKey, setLoadKey] = useState(0);
  const [shareNote, setShareNote] = useState('');
  const shareTimer = useRef<number | null>(null);
  const progress = useReadingProgress(state.status === 'ready');
  const retry = useCallback(() => setLoadKey((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    api
      .story(storyId)
      .then((data) => {
        if (cancelled) return;
        setState({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: 'error', notFound: true, error: 'This story could not be found. It may belong to an edition that has not been published.' });
        } else {
          setState({ status: 'error', error: error instanceof Error ? error.message : 'The story could not be loaded.' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [storyId, loadKey]);

  useEffect(() => {
    if (state.status === 'ready' && state.data) {
      document.title = `${state.data.story.headline} — The Daily Chronicle`;
    }
    return () => {
      document.title = 'The Daily Chronicle — Today’s Edition';
    };
  }, [state]);

  useEffect(() => {
    return () => {
      if (shareTimer.current) window.clearTimeout(shareTimer.current);
    };
  }, []);

  const data = state.data;
  const allStories = useMemo(() => {
    if (!data) return [];
    return [...data.more, { id: data.story.id, rank: data.story.rank, headline: data.story.headline, category: data.story.category }].sort(
      (a, b) => a.rank - b.rank,
    );
  }, [data]);

  if (state.status === 'loading') return <ArticleSkeleton />;

  if (state.status === 'error' || !data) {
    return (
      <div className="page-shell">
        <Masthead variant="compact" />
        <main className="container">
          <div className="standalone-message">
            <ErrorState
              title={state.notFound ? 'This story is not in the edition' : 'The story could not be loaded'}
              message={state.error ?? 'Please try again in a moment.'}
              onRetry={state.notFound ? undefined : retry}
            />
            <p className="standalone-message__hint">
              Return to <Link to="/">today’s front page</Link> or browse the <Link to="/archive">archive</Link>.
            </p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { story, edition, prev, next } = data;
  const dateLabel = formatLongDate(edition.publicationDate);
  const otherStories = data.more.filter((item) => item.id !== prev?.id && item.id !== next?.id).slice(0, 3);
  const publishers = uniquePublishers(story.sources);
  const factScore = Math.round((story.factCheck.score || 0) * 100);
  const isLlmChecked = story.factCheck.notes.some((note) => /claim|review|revis|source|attribut/i.test(note));

  const handleShare = async () => {
    const result = await shareLink({ title: story.headline, text: story.dek, url: window.location.href });
    setShareNote(result === 'copied' ? 'Link copied to clipboard' : result === 'shared' ? 'Story shared' : result === 'failed' ? 'Could not copy link' : '');
    if (shareTimer.current) window.clearTimeout(shareTimer.current);
    shareTimer.current = window.setTimeout(() => setShareNote(''), 2800);
  };

  return (
    <div className="page-shell story-shell">
      <div className="reading-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <Masthead variant="compact" date={edition.publicationDate} />
      <main className="container story-page">
        <div className="story-toolbar no-print">
          <Link to={`/edition/${edition.publicationDate}#story-${story.id}`} className="back-link">
            <ArrowLeft size={15} /> Back to the front page
          </Link>
          <span className="story-toolbar__edition">
            {formatMediumDate(edition.publicationDate)} Edition · Section {story.category}
          </span>
          <EditionActions
            compact
            date={edition.publicationDate}
            title={`The Daily Chronicle — ${formatMediumDate(edition.publicationDate)}`}
            text={story.headline}
            pdfDownload={false}
          />
        </div>

        <article className="story-article">
          <header className="story-article-header">
            <Link to={`/edition/${edition.publicationDate}#story-${story.id}`} className="kicker story-kicker">
              {story.kicker}
            </Link>
            <h1 className="story-headline">{story.headline}</h1>
            <p className="story-dek">{story.dek}</p>
            <div className="story-byline">
              <span>{story.byline}</span>
              <span>{dateLabel}</span>
              <span>
                <ClockIcon size={13} /> {story.readTimeMinutes} min read
              </span>
              <span className="story-byline__checked">
                <ShieldIcon size={13} /> Fact-checked
              </span>
            </div>
          </header>

          <figure className="story-figure">
            <ArticleImage story={story} className="story-media" priority sizes="(max-width: 1080px) 100vw, 1040px" />
            <figcaption className="caption story-caption">
              {story.image.caption} <span className="credit">{story.image.credit}</span>
            </figcaption>
          </figure>

          <div className="story-layout">
            <aside className="story-rail no-print" aria-label="Edition navigation">
              <h2 className="rail-title">In This Edition</h2>
              <ol className="rail-list">
                {allStories.map((item) => (
                  <li key={item.id} className={item.id === story.id ? 'active' : undefined}>
                    {item.id === story.id ? (
                      <span aria-current="page">
                        <span className="rail-num">{String(item.rank).padStart(2, '0')}</span>
                        <span>{item.headline}</span>
                      </span>
                    ) : (
                      <Link to={`/story/${item.id}`}>
                        <span className="rail-num">{String(item.rank).padStart(2, '0')}</span>
                        <span>{item.headline}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ol>

              <div className="rail-card">
                <span className="eyebrow">This Edition</span>
                <strong>{formatLongDate(edition.publicationDate)}</strong>
                <span>
                  US National Edition · Vol. {toRoman(edition.volume)}, No. {edition.issue}
                </span>
                <span>
                  Published {formatTimeET(edition.publishedAt ?? story.createdAt, edition.timezone)}
                </span>
                <div className="rail-card__actions">
                  <Link to={`/edition/${edition.publicationDate}`} className="rail-link">
                    Front page <ArrowRight size={13} />
                  </Link>
                  <a href={pdfPath(edition.publicationDate, true)} className="rail-link">
                    Download PDF <ArrowRight size={13} />
                  </a>
                </div>
              </div>

              <button type="button" className="btn rail-share" onClick={handleShare}>
                {shareNote ? <CheckIcon size={14} /> : <ShareIcon size={14} />}
                <span>{shareNote || 'Share this story'}</span>
              </button>
            </aside>

            <div className="story-body">
              <div className="story-body-blocks">{renderBlocks(story.blocks)}</div>

              {story.tags.length > 0 ? (
                <div className="story-tags" aria-label="Topics">
                  {story.tags.map((tag) => (
                    <span className="tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              <section className="fact-box" aria-label="Fact-check summary">
                <div className="fact-box__main">
                  <h2>
                    <ShieldIcon size={18} /> Verified by the Fact-Check Desk
                  </h2>
                  <p>
                    {isLlmChecked
                      ? 'Every factual claim was checked against the reporting file before publication. Unsupported or misattributed statements were removed or revised.'
                      : 'Each paragraph is reporting text from the named sources below, with attribution preserved. No unsupported claims or invented quotations were added.'}
                  </p>
                </div>
                <div className="fact-box__score" aria-label={`Review score ${factScore} percent`}>
                  <strong>{factScore}%</strong>
                  <span>review score</span>
                </div>
                <ul className="fact-box__notes">
                  {story.factCheck.notes.map((note, index) => (
                    <li key={index}>
                      <CheckIcon size={14} /> {note}
                    </li>
                  ))}
                </ul>
                <p className="fact-box__meta">
                  {story.factCheck.claimsChecked} claims and figures reviewed · {story.wordCount} words · checked{' '}
                  {formatDateTimeLong(story.factCheck.checkedAt, edition.timezone)} ·{' '}
                  {story.factCheck.status === 'revised' ? 'Revised after review' : 'Passed review'}
                </p>
              </section>

              <section className="sources-box" aria-labelledby="story-sources-heading">
                <div className="sources-box__head">
                  <h2 id="story-sources-heading">Reporting & Sources</h2>
                  <span>
                    {story.sources.length} source{story.sources.length === 1 ? '' : 's'} · {publishers.length} publisher
                    {publishers.length === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="sources-box__intro">
                  This article draws on the following reporting. Open any source to read the original work at its
                  publisher.
                </p>
                <div className="source-list">
                  {story.sources.map((source) => (
                    <a
                      key={source.url}
                      className="source-item"
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="source-item__body">
                        <span className="source-item__publisher">
                          {source.publisher}
                          {source.role === 'primary' ? <em>Primary source</em> : null}
                          {source.role === 'reference' ? <em>Reference</em> : null}
                        </span>
                        <span className="source-item__title">{source.title}</span>
                        {source.publishedAt ? (
                          <span className="source-item__date">{formatDateTimeLong(source.publishedAt, edition.timezone)}</span>
                        ) : null}
                      </span>
                      <ArrowUpRight size={17} />
                    </a>
                  ))}
                </div>
              </section>

              <div className="story-disclaimer">
                <LinkIcon size={14} />
                <p>
                  <strong>About this story:</strong> The Daily Chronicle publishes original summaries of reporting by
                  named news organizations. Quotations and statistics belong to those sources, and synthetic visuals
                  are always labeled. See something that needs correcting? The newsroom records are public on the{' '}
                  <Link to="/newsroom">Newsroom desk</Link>.
                </p>
              </div>

              <nav className="story-nav no-print" aria-label="Adjacent stories in this edition">
                {prev ? (
                  <Link to={`/story/${prev.id}`} className="story-nav__item">
                    <span className="eyebrow">
                      <ArrowLeft size={13} /> Previous in this edition
                    </span>
                    <span className="story-nav__headline">{prev.headline}</span>
                  </Link>
                ) : (
                  <Link to={`/edition/${edition.publicationDate}`} className="story-nav__item">
                    <span className="eyebrow">
                      <ArrowLeft size={13} /> Front page
                    </span>
                    <span className="story-nav__headline">Return to the full edition</span>
                  </Link>
                )}
                {next ? (
                  <Link to={`/story/${next.id}`} className="story-nav__item story-nav__item--next">
                    <span className="eyebrow">
                      Next in this edition <ArrowRight size={13} />
                    </span>
                    <span className="story-nav__headline">{next.headline}</span>
                  </Link>
                ) : (
                  <Link to="/archive" className="story-nav__item story-nav__item--next">
                    <span className="eyebrow">
                      Previous editions <ArrowRight size={13} />
                    </span>
                    <span className="story-nav__headline">Browse the archive</span>
                  </Link>
                )}
              </nav>

              {otherStories.length > 0 ? (
                <section className="more-stories no-print" aria-labelledby="more-stories-heading">
                  <div className="section-heading">
                    <h2 id="more-stories-heading">More From This Edition</h2>
                    <Link to={`/edition/${edition.publicationDate}`} className="section-meta section-meta--link">
                      Full front page <ArrowRight size={12} />
                    </Link>
                  </div>
                  <div className="more-stories__grid">
                    {otherStories.map((item) => (
                      <Link key={item.id} to={`/story/${item.id}`} className="more-story">
                        <span className="more-story__meta">
                          No. {item.rank} · {item.category}
                        </span>
                        <span className="more-story__headline">{item.headline}</span>
                        <span className="more-story__cta">
                          Read story <ArrowRight size={13} />
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          </div>
        </article>
      </main>
      <Footer edition={edition} pageNumber={story.rank + 1} totalPages={7} />
    </div>
  );
}
