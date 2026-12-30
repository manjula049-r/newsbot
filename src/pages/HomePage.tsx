import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Edition, EditionSummary } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import FrontPage from '../components/FrontPage';
import { ErrorState, FrontPageSkeleton } from '../components/States';

interface LoadState {
  status: 'loading' | 'ready' | 'error';
  edition?: Edition;
  previous?: EditionSummary | null;
  error?: string;
  notFound?: boolean;
}

export default function HomePage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [requestId, setRequestId] = useState(0);

  const load = useCallback(() => {
    setRequestId((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    api
      .latestEdition()
      .then((result) => {
        if (cancelled) return;
        setState({ status: 'ready', edition: result.edition, previous: result.previous });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: 'error', notFound: true, error: 'No edition has been published yet. The scheduler will produce one at the next publication time.' });
        } else {
          setState({ status: 'error', error: error instanceof Error ? error.message : 'The edition could not be loaded.' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requestId]);

  // Poll for the latest edition so the front page and its date advance on their own
  // when a new day’s edition is published — no manual browser refresh needed.
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const result = await api.latestEdition();
        if (cancelled) return;
        setState((current) => {
          if (
            current.status === 'ready' &&
            current.edition &&
            current.edition.id === result.edition.id &&
            current.edition.updatedAt === result.edition.updatedAt
          ) {
            return current;
          }
          return { status: 'ready', edition: result.edition, previous: result.previous };
        });
      } catch {
        // Keep showing the current edition; the next poll can try again.
      }
    };
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  if (state.status === 'loading') return <FrontPageSkeleton />;

  if (state.status === 'error' || !state.edition) {
    return (
      <div className="page-shell">
        <div className="container">
          <div className="standalone-message">
            <Link to="/" className="standalone-message__brand">
              The Daily Chronicle
            </Link>
            <ErrorState
              title={state.notFound ? 'The first edition is on the presses' : 'Today’s edition could not be loaded'}
              message={state.error ?? 'Please try again in a moment.'}
              onRetry={load}
            />
            <p className="standalone-message__hint">
              Newsroom staff can start a generation from the <Link to="/newsroom">Newsroom desk</Link>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <FrontPage edition={state.edition} previous={state.previous} isLatest />;
}
