import { useEffect, useRef, useState } from 'react';
import { DownloadIcon, PrinterIcon, ShareIcon } from './Icons';
import { pdfPath, shareLink } from '../lib/format';

interface EditionActionsProps {
  date: string;
  title: string;
  text?: string;
  pdfDownload?: boolean;
  compact?: boolean;
}

export default function EditionActions({ date, title, text, pdfDownload = true, compact = false }: EditionActionsProps) {
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flash = (state: 'copied' | 'shared' | 'failed') => {
    setShareState(state);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setShareState('idle'), 2600);
  };

  const handleShare = async () => {
    const result = await shareLink({ title, text, url: window.location.href });
    if (result === 'copied') flash('copied');
    else if (result === 'shared') flash('shared');
    else if (result === 'failed') flash('failed');
  };

  return (
    <div className={`toolbar ${compact ? 'toolbar--compact' : ''}`} role="group" aria-label="Edition tools">
      <button type="button" className="btn" onClick={() => window.print()}>
        <PrinterIcon size={14} />
        <span>Print</span>
      </button>
      <a className="btn" href={pdfPath(date, true)} download={`the-daily-chronicle-${date}.pdf`}>
        <DownloadIcon size={14} />
        <span>{pdfDownload ? 'Download PDF' : 'PDF'}</span>
      </a>
      <button type="button" className="btn btn--ghost" onClick={handleShare} aria-live="polite">
        <ShareIcon size={14} />
        <span>
          {shareState === 'copied'
            ? 'Link copied'
            : shareState === 'shared'
              ? 'Shared'
              : shareState === 'failed'
                ? 'Copy failed'
                : 'Share'}
        </span>
      </button>
    </div>
  );
}
