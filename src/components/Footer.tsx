import { Link } from 'react-router-dom';
import type { Edition } from '../../shared/types';
import { formatLongDate, formatTimeET, toRoman, todayEditionDate } from '../lib/format';
import { NEWSPAPER_NAME } from './Masthead';

type FooterEdition = Pick<Edition, 'publicationDate' | 'timezone' | 'volume' | 'issue' | 'publishedAt'>;

interface FooterProps {
  edition?: FooterEdition | null;
  pageNumber?: number;
  totalPages?: number;
}

export default function Footer({ edition, pageNumber = 1, totalPages = 1 }: FooterProps) {
  const dateLabel = edition ? formatLongDate(edition.publicationDate) : formatLongDate(todayEditionDate());
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" className="footer-brand__name">
              {NEWSPAPER_NAME}
            </Link>
            <p>
              Six essential stories shaping America, researched, written, checked and composed every morning — then
              set on a single broadsheet front page.
            </p>
          </div>
          <div className="footer-col">
            <h4>This Edition</h4>
            <span>{dateLabel}</span>
            <span>
              US National Edition
              {edition ? ` · Vol. ${toRoman(edition.volume)}, No. ${edition.issue}` : ''}
            </span>
            <span>Page {pageNumber} of {totalPages}</span>
            {edition?.publishedAt ? <span>Published {formatTimeET(edition.publishedAt, edition.timezone)}</span> : null}
          </div>
          <div className="footer-col">
            <h4>The Newspaper</h4>
            <Link to="/">Today’s Paper</Link>
            <Link to="/archive">Previous Editions</Link>
            <Link to="/newsroom">Inside the Newsroom</Link>
            {edition ? <a href={`/api/editions/${edition.publicationDate}/pdf?download=1`}>Download PDF Edition</a> : null}
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {dateLabel.slice(-4)} {NEWSPAPER_NAME} · An automated daily newspaper
          </span>
          <span>Reporting attributed to its original publishers · Synthetic visuals always labeled</span>
        </div>
      </div>
    </footer>
  );
}
