import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Edition, EditionSummary } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import FrontPage from '../components/FrontPage';
import { ErrorState, FrontPageSkeleton } from '../components/States';

interface LoadState {
  status: 'loading' | 'ready' | 'error';
  edition?: Edition;
  previous?: EditionSummary | null;
  next?: EditionSummary | null;
  error?: string;
  notFound?: boolean;
}

export default function EditionPage() {
  const { date = '' } = useParams();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [requestId, setRequestId] = useState(0);
  const load = useCallback(() => setRequestId((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    api
      .editionByDate(date)
      .then((result) => {
        if (cancelled) return;
        setState({ status: 'ready', edition: result.edition, previous: result.previous, next: result.next });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          setState({
            status: 'error',
            notFound: true,
            error: `No edition has been published for ${date}. It may not exist yet, or the address may be mistyped.`,
          });
        } else {
          setState({ status: 'error', error: error instanceof Error ? error.message : 'The edition could not be loaded.' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [date, requestId]);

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
              title={state.notFound ? 'That edition is not in the archive' : 'This edition could not be loaded'}
              message={state.error ?? 'Please try again in a moment.'}
              onRetry={state.notFound ? undefined : load}
            />
            <p className="standalone-message__hint">
              Looking for another day? <Link to="/archive">Browse every published edition</Link>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <FrontPage
      edition={state.edition}
      previous={state.previous}
      next={state.next}
      isLatest={!state.next}
    />
  );
}
