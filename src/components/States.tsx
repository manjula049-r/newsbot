import { Link } from 'react-router-dom';
import Masthead from './Masthead';
import Footer from './Footer';
import { RefreshIcon } from './Icons';

export function FrontPageSkeleton() {
  return (
    <div className="page-shell" aria-busy="true" aria-live="polite">
      <Masthead variant="full" />
      <main className="container front-page">
        <span className="sr-only">Loading today’s edition…</span>
        <div className="skeleton-bar">
          <span className="skeleton skeleton--line skeleton--short" />
          <span className="skeleton skeleton--button" />
        </div>
        <div className="front-grid">
          <div className="lead-story">
            <span className="skeleton skeleton--line skeleton--tiny" />
            <span className="skeleton skeleton--line skeleton--title" />
            <span className="skeleton skeleton--line skeleton--title skeleton--w80" />
            <span className="skeleton skeleton--line skeleton--w70" />
            <div className="skeleton skeleton--image skeleton--lead" />
            <div className="skeleton-text-grid">
              <div>
                <span className="skeleton skeleton--line" />
                <span className="skeleton skeleton--line" />
                <span className="skeleton skeleton--line skeleton--w80" />
                <span className="skeleton skeleton--line skeleton--w60" />
              </div>
              <div>
                <span className="skeleton skeleton--line skeleton--w60" />
                <span className="skeleton skeleton--line" />
                <span className="skeleton skeleton--line skeleton--w80" />
                <span className="skeleton skeleton--line skeleton--w70" />
              </div>
            </div>
          </div>
          <div className="secondary-story">
            <span className="skeleton skeleton--line skeleton--tiny" />
            <span className="skeleton skeleton--line skeleton--title skeleton--w80" />
            <span className="skeleton skeleton--line skeleton--w70" />
            <div className="skeleton skeleton--image skeleton--secondary" />
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--line skeleton--w80" />
            <span className="skeleton skeleton--line skeleton--w60" />
          </div>
        </div>
        <div className="skeleton-deck">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="skeleton-card">
              <span className="skeleton skeleton--line skeleton--tiny" />
              <span className="skeleton skeleton--line skeleton--title skeleton--w80" />
              <div className="skeleton skeleton--image skeleton--card" />
              <span className="skeleton skeleton--line" />
              <span className="skeleton skeleton--line skeleton--w80" />
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function ArticleSkeleton() {
  return (
    <div className="page-shell" aria-busy="true" aria-live="polite">
      <Masthead variant="compact" />
      <main className="container story-page">
        <span className="sr-only">Loading story…</span>
        <div className="story-skeleton">
          <span className="skeleton skeleton--line skeleton--tiny" />
          <span className="skeleton skeleton--line skeleton--title" />
          <span className="skeleton skeleton--line skeleton--title skeleton--w70" />
          <span className="skeleton skeleton--line skeleton--w60" />
          <div className="skeleton skeleton--image skeleton--story" />
          <div className="story-skeleton__body">
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--line skeleton--w80" />
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--line skeleton--w70" />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  homeLink?: boolean;
}

export function ErrorState({ title = 'The presses hit a snag', message, onRetry, homeLink = true }: ErrorStateProps) {
  return (
    <div className="error-state" role="alert">
      <span className="eyebrow">Stop the presses</span>
      <h2>{title}</h2>
      <p>{message}</p>
      <div className="error-state__actions">
        {onRetry ? (
          <button type="button" className="btn btn--primary" onClick={onRetry}>
            <RefreshIcon size={14} /> Try again
          </button>
        ) : null}
        {homeLink ? (
          <Link to="/" className="btn">
            Today’s Paper
          </Link>
        ) : null}
      </div>
    </div>
  );
}
