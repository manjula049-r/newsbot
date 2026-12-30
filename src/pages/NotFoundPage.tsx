import { Link } from 'react-router-dom';
import Masthead from '../components/Masthead';
import Footer from '../components/Footer';

export default function NotFoundPage() {
  return (
    <div className="page-shell">
      <Masthead variant="compact" />
      <main className="container">
        <div className="not-found">
          <span className="eyebrow">Page not found</span>
          <h1>This page has gone to press without us.</h1>
          <p>
            The address you followed does not match a page in The Daily Chronicle. Try today’s front page, or look
            through the archive for a previous edition.
          </p>
          <div className="not-found__actions">
            <Link to="/" className="btn btn--primary">
              Read Today’s Paper
            </Link>
            <Link to="/archive" className="btn">
              Browse the Archive
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
