/** Calendar and timezone helpers. All publication logic is anchored to calendar dates, never 24-hour intervals. */

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  minutesOfDay: number;
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'long',
      hourCycle: 'h23',
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Wall-clock parts for an instant in a given IANA timezone. Handles DST via Intl. */
export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '00';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: get('weekday'),
    date: dateStr,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutesOfDay: hour * 60 + minute,
  };
}

export function parseDateOnly(date: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Invalid calendar date: ${date}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${date}`);
  }
  return { year, month, day };
}

/** Add days to a YYYY-MM-DD calendar date without involving timezones or DST. */
export function addCalendarDays(date: string, days: number): string {
  const { year, month, day } = parseDateOnly(date);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate(),
  ).padStart(2, '0')}`;
}

export function parseTimeOnly(time: string): { hour: number; minute: number; minutes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) throw new Error(`Invalid publication time "${time}". Use 24-hour HH:mm.`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return { hour, minute, minutes: hour * 60 + minute };
}

function offsetMs(instant: Date, timeZone: string): number {
  const p = getZonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Convert a wall-clock date and time in an IANA timezone to the UTC instant.
 * Iterates the offset twice so daylight-saving transitions resolve correctly.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const { year, month, day } = parseDateOnly(date);
  const { hour, minute } = parseTimeOnly(time);
  const target = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = new Date(target);
  for (let i = 0; i < 3; i += 1) {
    const offset = offsetMs(guess, timeZone);
    const next = new Date(target - offset);
    if (next.getTime() === guess.getTime()) break;
    guess = next;
  }
  return guess;
}

/**
 * The edition date a publication instant belongs to, given a publication time.
 * At 00:00 this is simply the local calendar date. At 06:00, the 06:00 run
 * publishes that same day's edition; earlier morning ticks still point at the
 * previous day's edition (which should already exist).
 */
export function editionDateFor(now: Date, timeZone: string, publishAt: string): string {
  const local = getZonedParts(now, timeZone);
  const { minutes } = parseTimeOnly(publishAt);
  return local.minutesOfDay >= minutes ? local.date : addCalendarDays(local.date, -1);
}

/** Next scheduled publication instant (today at PUBLISH_AT if still ahead, otherwise tomorrow). */
export function nextPublicationInstant(now: Date, timeZone: string, publishAt: string): { at: Date; editionDate: string } {
  const local = getZonedParts(now, timeZone);
  const { minutes } = parseTimeOnly(publishAt);
  const isAhead = local.minutesOfDay < minutes;
  const editionDate = isAhead ? local.date : addCalendarDays(local.date, 1);
  return { at: zonedTimeToUtc(editionDate, publishAt, timeZone), editionDate };
}

export function formatDateLong(date: string): string {
  const { year, month, day } = parseDateOnly(date);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

export function formatDateShort(date: string): string {
  const { year, month, day } = parseDateOnly(date);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

export function formatTimeET(iso: string | null | undefined, timeZone = 'America/New_York'): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(d);
  return formatted.replace('GMT-5', 'ET').replace('GMT-4', 'ET');
}

export function relativeDayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addCalendarDays(today, -1)) return 'Yesterday';
  return formatDateShort(date);
}

export function daysBetween(a: string, b: string): number {
  const pa = parseDateOnly(a);
  const pb = parseDateOnly(b);
  return Math.round(
    (Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86_400_000,
  );
}
