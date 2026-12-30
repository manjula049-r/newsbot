import { Link } from 'react-router-dom';
import type { Edition, EditionSummary, Story } from '../../shared/types';
import Masthead from './Masthead';
import Footer from './Footer';
import ArticleImage from './ArticleImage';
import EditionActions from './Toolbar';
import { ArrowLeft, ArrowRight, ArrowUpRight, ShieldIcon } from './Icons';
import {
  formatLongDate,
  formatMediumDate,
  formatShortDate,
  formatTimeET,
  imageTypeLabel,
  sourcesLine,
  uniquePublishers,
} from '../lib/format';

interface FrontPageProps {
  edition: Edition;
  previous?: EditionSummary | null;
  next?: EditionSummary | null;
  isLatest: boolean;
}

function StoryCard({ story }: { story: Story }) {
  return (
    <article className="story-card" id={`story-${story.id}`}>
      <div className="card-top">
        <Link to={`/story/${story.id}`} className="kicker">
          {story.category}
        </Link>
        <span className="card-rank">No. {story.rank}</span>
      </div>
      <h3 className="card-headline">
        <Link to={`/story/${story.id}`}>{story.headline}</Link>
      </h3>
      <Link to={`/story/${story.id}`} className="card-media-link" tabIndex={-1} aria-hidden="true">
        <ArticleImage story={story} className="card-media" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" />
      </Link>
      <p className="caption card-caption">
        {story.image.caption} <span className="credit">{story.image.credit}</span>
      </p>
      <p className="card-summary">{story.summary}</p>
      <div className="card-footer">
        <span className="card-sources" title={uniquePublishers(story.sources).join(', ')}>
          {story.sources.length} source{story.sources.length === 1 ? '' : 's'} · {sourcesLine(story)}
        </span>
        <Link to={`/story/${story.id}`} className="continue-link continue-link--small">
          Read <ArrowRight size={13} />
        </Link>
      </div>
    </article>
  );
}

function PreviousEditionCard({ label, summary, direction = 'previous' }: { label: string; summary: EditionSummary; direction?: 'previous' | 'next' }) {
  return (
    <Link to={`/edition/${summary.publicationDate}`} className="prev-edition">
      <span className="prev-edition__media">
        {summary.leadImage ? <img src={summary.leadImage} alt="" loading="lazy" /> : <span className="figure-fallback" />}
      </span>
      <span className="prev-edition__body">
        <span className="eyebrow">{label} · {formatMediumDate(summary.publicationDate)}</span>
        <span className="prev-edition__headline">{summary.headline}</span>
        <span className="prev-edition__meta">
          {summary.storyCount} stories · Vol. I, No. {summary.issue}
        </span>
      </span>
      <span className="prev-edition__cta">
        {direction === 'previous' ? 'Read the edition' : 'Open newer edition'} <ArrowRight size={15} />
      </span>
    </Link>
  );
}

export default function FrontPage({ edition, previous, next, isLatest }: FrontPageProps) {
  const stories = [...edition.stories].sort((a, b) => a.rank - b.rank);
  const lead = stories[0];
  const secondary = stories[1];
  const remaining = stories.slice(2, 6);

  if (!lead || !secondary) {
    return (
      <div className="page-shell">
        <Masthead edition={edition} />
        <main className="container">
          <div className="empty-state">
            <h1>This edition is still being typeset.</h1>
            <p>The full front page will appear here as soon as the newsroom finishes its work.</p>
          </div>
        </main>
        <Footer edition={edition} />
      </div>
    );
  }

  const publishers = uniquePublishers(stories.flatMap((story) => story.sources));
  const sourceCount = edition.sourceCount ?? stories.reduce((sum, story) => sum + story.sources.length, 0);
  const imageCount = stories.filter((story) => story.image?.url).length;
  const syntheticCount = stories.filter((story) => story.image.imageType === 'ai_illustration' || story.image.imageType === 'illustration').length;
  const factChecked = stories.filter((story) => story.factCheck.status === 'passed' || story.factCheck.status === 'revised').length;
  const dateLabel = formatLongDate(edition.publicationDate);
  const previousStories = stories.slice(1, 5);
  const imageLabel = imageTypeLabel(lead);
  const editorNote =
    edition.editorNote ||
    'Six stories shaping America, selected for consequence rather than clicks, reported from named sources and composed as one front page.';

  return (
    <div className="page-shell">
      <a className="skip-link" href="#main-content">
        Skip to today’s front page
      </a>
      <Masthead edition={edition} variant="full" />
      <main id="main-content" className="container front-page">
        <div className="edition-bar">
          <div className="edition-bar__left">
            <span className="edition-status">
              <span className={`status-dot ${isLatest ? 'status-dot--live' : 'status-dot--archive'}`} aria-hidden="true" />
              {isLatest ? 'Today’s Edition' : 'Archive Edition'}
            </span>
            <span className="edition-bar__date">{dateLabel}</span>
            <span className="edition-bar__meta">
              {edition.status === 'published' ? 'Published' : edition.status} {formatTimeET(edition.publishedAt, edition.timezone)}
            </span>
          </div>
          <EditionActions
            date={edition.publicationDate}
            title={`The Daily Chronicle — ${formatMediumDate(edition.publicationDate)}`}
            text={edition.headline}
          />
        </div>

        {!isLatest ? (
          <div className="archive-ribbon no-print">
            <span>
              You are reading the edition of <strong>{formatMediumDate(edition.publicationDate)}</strong>.
            </span>
            <span className="archive-ribbon__links">
              {next ? (
                <Link to={`/edition/${next.publicationDate}`}>
                  Newer edition: {formatShortDate(next.publicationDate)} <ArrowRight size={13} />
                </Link>
              ) : (
                <Link to="/">
                  Read today’s edition <ArrowRight size={13} />
                </Link>
              )}
              <Link to="/archive">All editions</Link>
            </span>
          </div>
        ) : null}

        <section className="front-grid" aria-label="Front page lead stories">
          <article className="lead-story" id={`story-${lead.id}`}>
            <div className="lead-head">
              <Link to={`/story/${lead.id}`} className="kicker lead-kicker">
                {lead.kicker}
              </Link>
              <h1 className="lead-headline">
                <Link to={`/story/${lead.id}`}>{lead.headline}</Link>
              </h1>
              <p className="lead-dek">{lead.dek}</p>
              <div className="byline-row">
                <span>{lead.byline}</span>
                <span>{dateLabel}</span>
                <span>{lead.readTimeMinutes} min read</span>
              </div>
            </div>

            <Link to={`/story/${lead.id}`} className="lead-media-link" aria-label={`Read the full story: ${lead.headline}`}>
              <ArticleImage story={lead} className="lead-media" priority sizes="(max-width: 900px) 100vw, 66vw" />
            </Link>
            <p className="caption lead-caption">
              {lead.image.caption} <span className="credit">{lead.image.credit}</span>
            </p>

            <div className="lead-body">
              <div className="lead-summary-wrap">
                <p className="lead-summary">
                  <span className="dropcap" aria-hidden="true">
                    {lead.summary.charAt(0)}
                  </span>
                  {lead.summary.slice(1)}
                </p>
                <Link to={`/story/${lead.id}`} className="continue-link">
                  Continue reading the full story <ArrowRight size={15} />
                </Link>
                <div className="lead-trust">
                  <span>
                    <ShieldIcon size={14} /> Checked against {lead.sources.length} source{lead.sources.length === 1 ? '' : 's'}
                  </span>
                  <span>{lead.wordCount} words</span>
                  {imageLabel ? <span>{imageLabel}</span> : null}
                </div>
              </div>

              <aside className="briefing-box" aria-label="Inside today’s paper">
                <h2 className="mini-label">Inside Today’s Paper</h2>
                <ol className="briefing-list">
                  {previousStories.map((story) => (
                    <li key={story.id}>
                      <span className="briefing-num" aria-hidden="true">
                        {String(story.rank).padStart(2, '0')}
                      </span>
                      <span>
                        <Link to={`/story/${story.id}`} className="briefing-headline">
                          {story.headline}
                        </Link>
                        <span className="briefing-cat">
                          {story.category} · {story.readTimeMinutes} min read
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
                <Link to={`/story/${stories[5].id}`} className="briefing-more">
                  Plus: {stories[5].category} — {stories[5].headline}
                </Link>
              </aside>
            </div>
          </article>

          <aside className="secondary-story" id={`story-${secondary.id}`} aria-label="Secondary front-page story">
            <div className="secondary-head">
              <div className="kicker-row">
                <Link to={`/story/${secondary.id}`} className="kicker">
                  {secondary.kicker}
                </Link>
                <span className="card-rank">No. 2</span>
              </div>
              <h2 className="secondary-headline">
                <Link to={`/story/${secondary.id}`}>{secondary.headline}</Link>
              </h2>
              <p className="secondary-dek">{secondary.dek}</p>
            </div>
            <Link to={`/story/${secondary.id}`} className="secondary-media-link" tabIndex={-1} aria-hidden="true">
              <ArticleImage story={secondary} className="secondary-media" priority sizes="(max-width: 900px) 100vw, 30vw" />
            </Link>
            <p className="caption secondary-caption">
              {secondary.image.caption} <span className="credit">{secondary.image.credit}</span>
            </p>
            <p className="secondary-summary">{secondary.summary}</p>
            <Link to={`/story/${secondary.id}`} className="continue-link">
              Continue reading <ArrowRight size={15} />
            </Link>
            <div className="source-line">
              <span>
                {secondary.sources.length} source{secondary.sources.length === 1 ? '' : 's'} · {sourcesLine(secondary)}
              </span>
              <span>{secondary.readTimeMinutes} min read</span>
            </div>
          </aside>
        </section>

        <section className="lower-section" aria-labelledby="news-in-full">
          <div className="section-heading">
            <h2 id="news-in-full">The News in Full</h2>
            <span className="section-meta">Four more stories from this edition</span>
          </div>
          <div className="lower-deck">
            {remaining.map((story) => (
              <StoryCard key={story.id} story={story} />
            ))}
          </div>
        </section>

        <section className="standards-section" aria-label="Editor’s note and editorial standards">
          <div className="editor-note">
            <span className="eyebrow">From the Editor’s Desk</span>
            <h2>Why these six stories</h2>
            <p>{editorNote}</p>
            <p className="signature">— The Daily Chronicle Editorial Desk</p>
          </div>
          <div className="how-made">
            <span className="eyebrow">How this edition was made</span>
            <h2>Researched. Written. Checked. Set in type.</h2>
            <div className="stats-grid">
              <div className="stat">
                <strong>6</strong>
                <span>Stories</span>
              </div>
              <div className="stat">
                <strong>{sourceCount}</strong>
                <span>Sources cited</span>
              </div>
              <div className="stat">
                <strong>{publishers.length}</strong>
                <span>Publishers</span>
              </div>
              <div className="stat">
                <strong>
                  {factChecked}/{stories.length}
                </strong>
                <span>Fact-checked</span>
              </div>
              <div className="stat">
                <strong>
                  {imageCount}/{stories.length}
                </strong>
                <span>Visuals</span>
              </div>
              <div className="stat">
                <strong>{syntheticCount}</strong>
                <span>Labeled illustrations</span>
              </div>
            </div>
            <p className="how-made__copy">
              Our automated newsroom scans credible wires and newspapers, clusters coverage of the same event, ranks
              stories for importance, impact, recency, credibility and range, then writes and checks each article
              against the reporting file. Illustrations are labeled wherever they could be mistaken for photographs.
            </p>
            <Link to="/newsroom" className="continue-link">
              Inside the newsroom <ArrowRight size={15} />
            </Link>
          </div>
        </section>

        <section className="sources-section" aria-labelledby="sources-heading">
          <div className="section-heading section-heading--sources">
            <h2 id="sources-heading">Sources in This Edition</h2>
            <span className="section-meta">
              {sourceCount} citations · {publishers.length} publishers · opens original reporting
            </span>
          </div>
          <p className="sources-intro">
            Every article is a rewrite of reporting by the news organizations below. Follow any link to read the
            original work; quotations and statistics remain attributable to those publishers.
          </p>
          <div className="sources-grid">
            {stories.map((story) => (
              <div className="source-story" key={story.id}>
                <span className="source-story__num">{String(story.rank).padStart(2, '0')}</span>
                <div>
                  <h3>
                    <Link to={`/story/${story.id}`}>{story.headline}</Link>
                  </h3>
                  <div className="source-links">
                    {story.sources.map((source) => (
                      <a
                        key={`${story.id}-${source.url}`}
                        className="source-link"
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={source.title}
                      >
                        {source.publisher} <ArrowUpRight size={11} />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {isLatest && previous ? (
          <section className="previous-wrap no-print" aria-label="Previous edition">
            <span className="eyebrow">Catch up on what you missed</span>
            <PreviousEditionCard label="Yesterday’s Edition" summary={previous} direction="previous" />
          </section>
        ) : null}

        {!isLatest ? (
          <nav className="edition-pager no-print" aria-label="Browse editions">
            {previous ? (
              <Link to={`/edition/${previous.publicationDate}`} className="edition-pager__link">
                <span className="eyebrow">
                  <ArrowLeft size={13} /> Previous edition
                </span>
                <span className="edition-pager__date">{formatMediumDate(previous.publicationDate)}</span>
                <span className="edition-pager__headline">{previous.headline}</span>
              </Link>
            ) : (
              <Link to="/archive" className="edition-pager__link">
                <span className="eyebrow">
                  <ArrowLeft size={13} /> All editions
                </span>
                <span className="edition-pager__headline">Browse the archive</span>
              </Link>
            )}
            {next ? (
              <Link to={`/edition/${next.publicationDate}`} className="edition-pager__link edition-pager__link--next">
                <span className="eyebrow">
                  Newer edition <ArrowRight size={13} />
                </span>
                <span className="edition-pager__date">{formatMediumDate(next.publicationDate)}</span>
                <span className="edition-pager__headline">{next.headline}</span>
              </Link>
            ) : (
              <Link to="/" className="edition-pager__link edition-pager__link--next">
                <span className="eyebrow">
                  Today’s paper <ArrowRight size={13} />
                </span>
                <span className="edition-pager__headline">Read the latest edition</span>
              </Link>
            )}
          </nav>
        ) : null}

        <div className="print-colophon" aria-hidden="true">
          {`The Daily Chronicle · ${dateLabel} · US National Edition · Page 1 of 1 · ${typeof window !== 'undefined' ? window.location.href : ''}`}
        </div>
      </main>
      <Footer edition={edition} pageNumber={1} totalPages={1} />
    </div>
  );
}
