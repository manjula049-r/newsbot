import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCalendarDays,
  editionDateFor,
  nextPublicationInstant,
  parseDateOnly,
  zonedTimeToUtc,
} from './time.ts';

const NY = 'America/New_York';

test('edition date rolls at midnight US Eastern, not at a fixed UTC hour', () => {
  // 2026-12-29T04:59:59Z is 11:59:59 p.m. EST on Dec 28.
  assert.equal(editionDateFor(new Date('2026-12-29T04:59:59Z'), NY, '00:00'), '2026-12-28');
  // One second later is midnight in New York: a new calendar day begins.
  assert.equal(editionDateFor(new Date('2026-12-29T05:00:00Z'), NY, '00:00'), '2026-12-29');
});

test('zoned midnight stays at local midnight across daylight-saving changes', () => {
  // Spring forward: Sunday, March 8, 2026. Midnight is still EST (UTC-5).
  assert.equal(zonedTimeToUtc('2026-03-08', '00:00', NY).toISOString(), '2026-03-08T05:00:00.000Z');
  // The next midnight is EDT (UTC-4): only 23 real hours later.
  assert.equal(zonedTimeToUtc('2026-03-09', '00:00', NY).toISOString(), '2026-03-09T04:00:00.000Z');

  // Fall back: Sunday, November 1, 2026. Midnight is still EDT; the following midnight is EST.
  assert.equal(zonedTimeToUtc('2026-11-01', '00:00', NY).toISOString(), '2026-11-01T04:00:00.000Z');
  assert.equal(zonedTimeToUtc('2026-11-02', '00:00', NY).toISOString(), '2026-11-02T05:00:00.000Z');
  assert.equal(
    zonedTimeToUtc('2026-11-02', '00:00', NY).getTime() - zonedTimeToUtc('2026-11-01', '00:00', NY).getTime(),
    25 * 3_600_000,
  );
});

test('next publication instant finds the next local midnight and its edition date', () => {
  const before = nextPublicationInstant(new Date('2026-12-29T04:59:00Z'), NY, '00:00');
  assert.equal(before.editionDate, '2026-12-29');
  assert.equal(before.at.toISOString(), '2026-12-29T05:00:00.000Z');

  // Exactly at the trigger the next run is the following day, not the same instant again.
  const atTrigger = nextPublicationInstant(new Date('2026-12-29T05:00:00Z'), NY, '00:00');
  assert.equal(atTrigger.editionDate, '2026-12-30');
  assert.equal(atTrigger.at.toISOString(), '2026-12-30T05:00:00.000Z');
});

test('configurable early-morning publication time maps to the same calendar date', () => {
  // 05:59 a.m. ET on Dec 29 is still before a 06:00 publish time, so the current edition date is Dec 28.
  assert.equal(editionDateFor(new Date('2026-12-29T10:59:00Z'), NY, '06:00'), '2026-12-28');
  // 06:00 a.m. ET on Dec 29 starts the Dec 29 edition.
  assert.equal(editionDateFor(new Date('2026-12-29T11:00:00Z'), NY, '06:00'), '2026-12-29');
  assert.equal(zonedTimeToUtc('2026-12-29', '06:00', NY).toISOString(), '2026-12-29T11:00:00.000Z');
});

test('calendar arithmetic is independent of timezone and month lengths', () => {
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addCalendarDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addCalendarDays('2028-03-01', -1), '2028-02-29');
  assert.throws(() => parseDateOnly('2026-02-30'));
  assert.throws(() => parseDateOnly('12/28/2026'));
});
