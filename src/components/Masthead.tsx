import { Link, useLocation } from 'react-router-dom';
import type { Edition, StoryCategory } from '../../shared/types';
import { formatLongDate, formatMediumDate, toRoman, todayEditionDate } from '../lib/format';

export const NEWSPAPER_NAME = 'The Daily Chronicle';

const NAV_LABELS: Record<string, string> = {
  Politics: 'Politics',
  World: 'World',
  Economy: 'Business',
  Technology: 'Technology',
  'Health & Science': 'Health & Science',
  Environment: 'Climate',
  National: 'National',
  Justice: 'Justice',
  Culture: 'Culture',
};

interface MastheadProps {
  edition?: Edition | null;
  date?: string | null;
  variant?: 'full' | 'compact';
}

export default function Masthead({ edition, date, variant = 'full' }: MastheadProps) {
  const location = useLocation();
  const editionDate = edition?.publicationDate ?? date ?? null;
  const displayDate = editionDate ? formatLongDate(editionDate) : formatLongDate(todayEditionDate());
  const shortDate = editionDate ? formatMediumDate(editionDate) : 'Today’s Edition';
  const isOnEditionPage = edition ? location.pathname === `/edition/${edition.publicationDate}` : false;

  const navStories: Array<{ category: string; id: string }> = [];
  const seen = new Set<string>();
  for (const story of edition?.stories ?? []) {
    if (seen.has(story.category)) continue;
    seen.add(story.category);
    navStories.push({ category: story.category as StoryCategory, id: story.id });
  }

  const linkFor = (storyId: string): string => {
    if (!edition) return '/archive';
    if (location.pathname === '/' || isOnEditionPage) return `#story-${storyId}`;
    return `/edition/${edition.publicationDate}#story-${storyId}`;
  };

  const editionMetaLeft = edition ? `Vol. ${toRoman(edition.volume)} · No. ${edition.issue}` : 'Est. 2026';
  const editionMetaRight = edition ? `US National Edition · ${formatLongDate(edition.publicationDate)}` : 'US National Edition';

  return (
    <header className={`site-header ${variant === 'compact' ? 'site-header--compact' : ''}`}>
      <div className="utility-bar">
        <div className="utility-side utility-side--left">
          <Link to="/">Today’s Paper</Link>
          <span className="utility-edition">US National Edition</span>
        </div>
        <div className="utility-center">{displayDate}</div>
        <div className="utility-side utility-side--right">
          <Link to="/archive">Previous Editions</Link>
          <Link to="/newsroom">Newsroom</Link>
        </div>
      </div>

      {variant === 'full' ? (
        <>
          <div className="masthead-full">
            <div className="masthead-grid">
              <div className="masthead-flank masthead-flank--left">
                <span>{editionMetaLeft}</span>
                <span>Independent · Automated · Daily</span>
              </div>
              <Link to="/" className="masthead-name" aria-label={`${NEWSPAPER_NAME} — Today’s Edition`}>
                {NEWSPAPER_NAME}
              </Link>
              <div className="masthead-flank masthead-flank--right">
                <span>{editionMetaRight}</span>
                <span>{shortDate}</span>
              </div>
            </div>
          </div>
          <div className="double-rule" aria-hidden="true" />
          <nav className="section-nav" aria-label="Sections in this edition">
            <Link to="/">Front Page</Link>
            {navStories.map((item) => (
              <a key={item.id} href={linkFor(item.id)}>
                {NAV_LABELS[item.category] ?? item.category}
              </a>
            ))}
            <Link to="/archive">Archive</Link>
            <Link to="/newsroom">Newsroom</Link>
          </nav>
        </>
      ) : (
        <div className="compact-masthead">
          <Link to="/" className="compact-masthead__name" aria-label={`${NEWSPAPER_NAME} — Home`}>
            {NEWSPAPER_NAME}
          </Link>
          <span className="compact-masthead__tagline">The day’s essential reporting, set in ink and light.</span>
          <nav className="compact-masthead__links" aria-label="Primary">
            <Link to="/">Today’s Paper</Link>
            <Link to="/archive">Archive</Link>
            <Link to="/newsroom">Newsroom</Link>
          </nav>
        </div>
      )}
    </header>
  );
}
