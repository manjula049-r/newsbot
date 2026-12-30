import type { Edition, ScheduleState } from '../shared/types.ts';
import type { AppConfig } from './config.ts';
import type { NewsStore } from './store.ts';
import {
  editionDateFor,
  formatDateShort,
  getZonedParts,
  nextPublicationInstant,
  parseTimeOnly,
} from './lib/time.ts';

export interface TickResult {
  action: 'generated' | 'exists' | 'skipped' | 'failed' | 'not_due';
  editionDate: string;
  editionId?: string;
  message: string;
}

export type DueHandler = (editionDate: string, trigger: string) => Promise<Edition>;

/**
 * Daily Scheduler Agent.
 *
 * Wakes on a short interval and compares the *calendar date* in the publication
 * timezone with existing editions. It never uses `now + 24h`, so daylight-saving
 * transitions cannot shift or skip an edition. If the process was asleep or
 * restarted at midnight, the next tick catches up automatically; duplicate ticks
 * are harmless because the orchestrator enforces one edition per date.
 */
export class DailyScheduler {
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private stopped = true;
  private lastCheck: string | null = null;
  private lastTriggeredAt: string | null = null;
  private lastTriggeredDate: string | null = null;
  private lastResult: string | null = null;
  private lastAttemptAt = new Map<string, number>();
  private readonly tickMs: number;

  constructor(
    private readonly store: NewsStore,
    private readonly config: AppConfig,
    private readonly onDue: DueHandler,
    options: { tickMs?: number; autoStart?: boolean } = {},
  ) {
    this.tickMs = options.tickMs ?? 30_000;
    if (options.autoStart) this.start();
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    // Run soon after boot so a missed midnight is caught immediately.
    this.timer = setTimeout(() => void this.tick('startup'), 1_500);
    this.timer.unref?.();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick('interval'), this.tickMs);
    this.timer.unref?.();
  }

  private async tick(trigger: 'startup' | 'interval'): Promise<void> {
    if (!this.config.schedulerEnabled) {
      this.scheduleNext();
      return;
    }
    try {
      await this.runCheck(trigger);
    } catch (error) {
      this.lastResult = `Scheduler error: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      this.scheduleNext();
    }
  }

  /** Check whether the current edition date needs production. Safe to call repeatedly. */
  async runCheck(trigger = 'cron', now = new Date()): Promise<TickResult> {
    if (this.ticking) {
      return {
        action: 'skipped',
        editionDate: editionDateFor(now, this.config.timezone, this.config.publishAt),
        message: 'A scheduler check is already running.',
      };
    }
    this.ticking = true;
    try {
      this.lastCheck = now.toISOString();
      const editionDate = editionDateFor(now, this.config.timezone, this.config.publishAt);
      const existing = this.store.getEditionByDate(editionDate);

      if (existing?.status === 'published') {
        const message = `Edition ${editionDate} is already published; no duplicate created.`;
        this.lastResult = message;
        return { action: 'exists', editionDate, editionId: existing.id, message };
      }

      if (existing && existing.status === 'generating') {
        const message = `Edition ${editionDate} is already being generated.`;
        this.lastResult = message;
        return { action: 'skipped', editionDate, editionId: existing.id, message };
      }

      if (existing?.status === 'failed') {
        const lastAttempt = this.lastAttemptAt.get(editionDate) ?? 0;
        const cooldownMs = 10 * 60_000;
        if (Date.now() - lastAttempt < cooldownMs && existing.updatedAt) {
          const updatedAgo = Date.now() - new Date(existing.updatedAt).getTime();
          if (updatedAgo < cooldownMs) {
            const message = `Edition ${editionDate} failed recently; retry cooldown still active.`;
            this.lastResult = message;
            return { action: 'skipped', editionDate, editionId: existing.id, message };
          }
        }
      }

      this.lastAttemptAt.set(editionDate, Date.now());
      this.lastTriggeredAt = new Date().toISOString();
      this.lastTriggeredDate = editionDate;
      try {
        const edition = await this.onDue(editionDate, trigger);
        const message = `Edition ${editionDate} generated and published (${edition.stories.length} stories).`;
        this.lastResult = message;
        return { action: 'generated', editionDate, editionId: edition.id, message };
      } catch (error) {
        const message = `Generation for ${editionDate} failed: ${error instanceof Error ? error.message : String(error)}`;
        this.lastResult = message;
        return { action: 'failed', editionDate, message };
      }
    } finally {
      this.ticking = false;
    }
  }

  /** External cron endpoint entry point; behaves exactly like a scheduled tick. */
  async triggerNow(trigger = 'cron'): Promise<TickResult> {
    return this.runCheck(trigger, new Date());
  }

  state(now = new Date()): ScheduleState {
    const local = getZonedParts(now, this.config.timezone);
    const editionDate = editionDateFor(now, this.config.timezone, this.config.publishAt);
    const next = nextPublicationInstant(now, this.config.timezone, this.config.publishAt);
    const { hour, minute } = parseTimeOnly(this.config.publishAt);
    const timeLabel = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(2026, 0, 1, hour, minute)));
    return {
      timezone: this.config.timezone,
      publishAt: this.config.publishAt,
      schedulerEnabled: this.config.schedulerEnabled,
      editionDate,
      localTime: local.time,
      nextRunAt: next.at.toISOString(),
      nextEditionDate: next.editionDate,
      nextRunLabel: `${formatDateShort(next.editionDate)} · ${timeLabel} ${this.config.timezone === 'America/New_York' ? 'ET' : this.config.timezone}`,
      lastCheck: this.lastCheck,
      lastTriggeredAt: this.lastTriggeredAt,
      lastTriggeredDate: this.lastTriggeredDate,
      lastResult: this.lastResult,
      serverTime: now.toISOString(),
    };
  }
}
