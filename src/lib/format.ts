import type { Edition, Source, Story } from '../../shared/types';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parseDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1, 12));
}

/** Today's calendar date in the publication timezone (used only before an edition has loaded). */
export function todayEditionDate(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '01';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

/** Monday, December 28, 2026 */
export function formatLongDate(date: string): string {
  const d = parseDate(date);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** December 28, 2026 */
export function formatMediumDate(date: string): string {
  const d = parseDate(date);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** Dec 28, 2026 */
export function formatShortDate(date: string): string {
  const d = parseDate(date);
  return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** Monday, December 28, 2026 — for compact digital use. */
export function weekdayDate(date: string): string {
  const d = parseDate(date);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function formatTimeET(iso: string | null | undefined, timeZone = 'America/New_York'): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  const zone = timeZone === 'America/New_York' ? 'ET' : timeZone.split('/').pop()?.replace(/_/g, ' ') ?? '';
  return `${formatted} ${zone}`;
}

export function formatDateTimeLong(iso: string | null | undefined, timeZone = 'America/New_York'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  const future = diffMs < 0;
  const abs = Math.abs(diffMs);
  const minutes = Math.round(abs / 60_000);
  if (minutes < 1) return future ? 'in a moment' : 'just now';
  if (minutes < 60) return future ? `in ${minutes} min` : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return future ? `in ${hours} hr` : `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return future ? `in ${days} d` : `${days} d ago`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function toRoman(value: number): string {
  const numerals: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let remaining = Math.max(1, Math.round(value));
  let output = '';
  for (const [amount, numeral] of numerals) {
    while (remaining >= amount) {
      output += numeral;
      remaining -= amount;
    }
  }
  return output;
}

export function uniquePublishers(sources: Source[]): string[] {
  return sources.map((source) => source.publisher).filter((value, index, array) => array.indexOf(value) === index);
}

export function sourcesLine(story: Story): string {
  const publishers = uniquePublishers(story.sources);
  if (publishers.length === 0) return 'No sources listed';
  if (publishers.length <= 2) return publishers.join(' · ');
  return `${publishers.slice(0, 2).join(' · ')} +${publishers.length - 2}`;
}

export function imageTypeLabel(story: Story): string | null {
  if (story.image.imageType === 'ai_illustration') return 'AI-generated illustration';
  if (story.image.imageType === 'illustration') return 'Editorial illustration';
  if (story.image.imageType === 'file_photo') return 'File photo';
  if (story.image.imageType === 'editorial_photo') return 'Editorial photo';
  return null;
}

export function editionPath(edition: Pick<Edition, 'publicationDate'>): string {
  return `/edition/${edition.publicationDate}`;
}

export function pdfPath(date: string, download = false): string {
  return `/api/editions/${date}/pdf${download ? '?download=1' : ''}`;
}

export async function shareLink(data: { title: string; text?: string; url: string }): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title: data.title, text: data.text, url: data.url });
      return 'shared';
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    // If the Web Share API fails for a reason other than cancellation, fall back to the clipboard.
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(data.url);
      return 'copied';
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const area = document.createElement('textarea');
    area.value = data.url;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok ? 'copied' : 'failed';
  } catch {
    return 'failed';
  }
}

export function scrollToTop(smooth = false): void {
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
}
