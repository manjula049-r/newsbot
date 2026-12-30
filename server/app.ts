import { readFile, stat } from 'node:fs/promises';
import { timingSafeEqual as cryptoEqual } from 'node:crypto';
import path from 'node:path';
import { Hono, type Context } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { z } from 'zod';
import type {
  ApiError,
  GenerateResponse,
  NewsroomResponse,
  ScheduleState,
  StoryResponse,
} from '../shared/types.ts';
import type { AppConfig } from './config.ts';
import { publicConfig } from './config.ts';
import type { NewsStore } from './store.ts';
import type { DailyScheduler } from './scheduler.ts';
import { NewsroomOrchestrator, OrchestratorError, type GenerateInput } from './agents/orchestrator.ts';
import { FEEDS } from './providers/feeds.ts';
import { buildEditionPdf } from './pdf.ts';
import { parseDateOnly } from './lib/time.ts';

export interface AppHooks {
  /** Runs before every request (e.g. refresh an ephemeral serverless DB from remote storage). */
  beforeRequest?: () => Promise<void>;
  /** Runs after every request handler (e.g. upload the DB snapshot after mutations). */
  afterRequest?: (info: { method: string; path: string; status: number }) => Promise<void>;
}

export interface AppDependencies {
  config: AppConfig;
  store: NewsStore;
  orchestrator: NewsroomOrchestrator;
  scheduler: DailyScheduler;
  hooks?: AppHooks;
}

const GenerateSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
  force: z.boolean().optional(),
  trigger: z.string().max(40).optional(),
});

function securityHeaders(): Record<string, string> {
  return {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'SAMEORIGIN',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'cross-origin-opener-policy': 'same-origin',
  };
}

function bearerOrHeader(c: { req: { header: (name: string) => string | undefined } }, headerName: string): string {
  const direct = c.req.header(headerName);
  if (direct) return direct.trim();
  const authorization = c.req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  return match?.[1]?.trim() ?? '';
}

function timingSafeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return cryptoEqual(left, right);
}

function requestIsAdmin(c: { req: { header: (name: string) => string | undefined } }, config: AppConfig): boolean {
  if (!config.adminToken) return true;
  return timingSafeEqual(bearerOrHeader(c, 'x-admin-token'), config.adminToken);
}

function requestIsCron(c: { req: { header: (name: string) => string | undefined; query: (name: string) => string | undefined } }, config: AppConfig): boolean {
  if (!config.cronSecret) return true;
  const provided = bearerOrHeader(c, 'x-cron-secret') || c.req.query('secret') || '';
  return timingSafeEqual(provided, config.cronSecret);
}

function isoDateOrNull(value: string): string | null {
  try {
    parseDateOnly(value);
    return value;
  } catch {
    return null;
  }
}

export function createApp(deps: AppDependencies): Hono {
  const { config, store, orchestrator, scheduler, hooks } = deps;
  const app = new Hono();

  if (hooks?.beforeRequest || hooks?.afterRequest) {
    app.use('*', async (c, next) => {
      await hooks.beforeRequest?.();
      await next();
      try {
        await hooks.afterRequest?.({ method: c.req.method, path: c.req.path, status: c.res.status });
      } catch (error) {
        console.error('[hooks] afterRequest failed', error);
      }
    });
  }

  app.use('*', async (c, next) => {
    await next();
    for (const [key, value] of Object.entries(securityHeaders())) {
      if (!c.res.headers.has(key)) c.res.headers.set(key, value);
    }
    if (c.req.path.startsWith('/api/')) {
      c.res.headers.set('cache-control', c.req.method === 'GET' ? 'no-store' : 'no-store');
    }
  });

  // ── Health & reader API ───────────────────────────────────────────────────

  app.get('/api/health', (c) => {
    const latest = store.getLatestPublished();
    return c.json({
      ok: true,
      time: new Date().toISOString(),
      latestEdition: latest ? { date: latest.publicationDate, stories: latest.stories.length } : null,
    });
  });

  app.get('/api/editions', (c) => {
    const limit = Math.min(60, Math.max(1, Number(c.req.query('limit') ?? 30) || 30));
    const offset = Math.max(0, Number(c.req.query('offset') ?? 0) || 0);
    const editions = store.listEditionSummaries(limit, offset);
    return c.json({ editions, limit, offset });
  });

  app.get('/api/editions/latest', (c) => {
    const edition = store.getLatestPublished();
    if (!edition) {
      return c.json<ApiError>({ error: 'No edition has been published yet.', code: 'NOT_FOUND' }, 404);
    }
    return c.json({ edition, previous: store.getAdjacentEditions(edition.publicationDate).previous });
  });

  app.get('/api/editions/:date', (c) => {
    const date = isoDateOrNull(c.req.param('date'));
    if (!date) return c.json<ApiError>({ error: 'Invalid edition date. Use YYYY-MM-DD.', code: 'VALIDATION' }, 400);
    const edition = store.getPublishedEditionByDate(date);
    if (!edition) return c.json<ApiError>({ error: `No published edition exists for ${date}.`, code: 'NOT_FOUND' }, 404);
    const adjacent = store.getAdjacentEditions(date);
    return c.json({ edition, previous: adjacent.previous, next: adjacent.next });
  });

  app.get('/api/editions/:date/pdf', async (c) => {
    const date = isoDateOrNull(c.req.param('date'));
    if (!date) return c.json<ApiError>({ error: 'Invalid edition date. Use YYYY-MM-DD.', code: 'VALIDATION' }, 400);
    const edition = store.getPublishedEditionByDate(date);
    if (!edition) return c.json<ApiError>({ error: `No published edition exists for ${date}.`, code: 'NOT_FOUND' }, 404);
    try {
      const pdf = await buildEditionPdf(edition, config);
      const download = c.req.query('download') === '1' || c.req.query('download') === 'true';
      const filename = `the-daily-chronicle-${date}.pdf`;
      return new Response(new Uint8Array(pdf), {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': `${download ? 'attachment' : 'inline'}; filename="${filename}"`,
          'content-length': String(pdf.length),
          'cache-control': 'public, max-age=300',
        },
      });
    } catch (error) {
      console.error('[pdf] failed to build edition PDF', error);
      return c.json<ApiError>({ error: 'The PDF could not be generated for this edition.', code: 'PDF_FAILED' }, 500);
    }
  });

  app.get('/api/stories/:storyId', (c) => {
    const found = store.getStoryById(c.req.param('storyId'));
    if (!found || found.edition.status !== 'published') {
      return c.json<ApiError>({ error: 'Story not found.', code: 'NOT_FOUND' }, 404);
    }
    const { story, edition } = found;
    const index = edition.stories.findIndex((s) => s.id === story.id);
    const prev = index > 0 ? edition.stories[index - 1] : null;
    const next = index >= 0 && index < edition.stories.length - 1 ? edition.stories[index + 1] : null;
    const response: StoryResponse = {
      story,
      edition: {
        id: edition.id,
        publicationDate: edition.publicationDate,
        volume: edition.volume,
        issue: edition.issue,
        timezone: edition.timezone,
        publishedAt: edition.publishedAt,
        status: edition.status,
      },
      prev: prev ? { id: prev.id, headline: prev.headline, rank: prev.rank } : null,
      next: next ? { id: next.id, headline: next.headline, rank: next.rank } : null,
      more: edition.stories
        .filter((s) => s.id !== story.id)
        .map((s) => ({ id: s.id, rank: s.rank, headline: s.headline, category: s.category })),
    };
    return c.json(response);
  });

  app.get('/api/schedule', (c) => c.json<ScheduleState>(scheduler.state()));

  app.get('/api/newsroom', (c) => {
    const summaries = store.listEditionSummaries(40, 0);
    const response: NewsroomResponse = {
      schedule: scheduler.state(),
      config: publicConfig(config, FEEDS.length),
      editions: summaries,
      latestRuns: store.listRuns(null, 60),
      stats: store.stats(),
    };
    return c.json(response);
  });

  // ── Admin generation API ──────────────────────────────────────────────────

  app.post('/api/admin/generate', async (c) => {
    if (!requestIsAdmin(c, config)) {
      return c.json<ApiError>({ error: 'Admin authorization required. Provide x-admin-token or a Bearer token.', code: 'UNAUTHORIZED' }, 401);
    }
    let payload: unknown = {};
    try {
      const text = await c.req.text();
      payload = text.trim() ? JSON.parse(text) : {};
    } catch {
      return c.json<ApiError>({ error: 'Request body must be valid JSON.', code: 'VALIDATION' }, 400);
    }
    const parsed = GenerateSchema.safeParse(payload);
    if (!parsed.success) {
      return c.json<ApiError>({ error: parsed.error.issues.map((issue) => issue.message).join('; '), code: 'VALIDATION' }, 400);
    }
    const input: GenerateInput = {
      date: parsed.data.date,
      force: parsed.data.force,
      trigger: parsed.data.trigger ?? 'manual',
    };
    try {
      const outcome = await orchestrator.generateEdition(input);
      const response: GenerateResponse = {
        edition: outcome.edition,
        duplicate: outcome.duplicate,
        message: outcome.message,
      };
      return c.json(response, outcome.duplicate ? 200 : 201);
    } catch (error) {
      if (error instanceof OrchestratorError) {
        const status =
          error.code === 'VALIDATION' ? 400 : error.code === 'CONFLICT' ? 409 : error.code === 'NOT_FOUND' ? 404 : 500;
        return c.json<ApiError>(
          { error: error.message, code: error.code, ...(error.edition ? { edition: error.edition } : {}) },
          status as 400 | 404 | 409 | 500,
        );
      }
      console.error('[generate] unexpected error', error);
      return c.json<ApiError>({ error: 'Unexpected generation error.', code: 'GENERATION' }, 500);
    }
  });

  app.post('/api/admin/editions/:date/retry', async (c) => {
    if (!requestIsAdmin(c, config)) {
      return c.json<ApiError>({ error: 'Admin authorization required.', code: 'UNAUTHORIZED' }, 401);
    }
    const date = isoDateOrNull(c.req.param('date'));
    if (!date) return c.json<ApiError>({ error: 'Invalid edition date. Use YYYY-MM-DD.', code: 'VALIDATION' }, 400);
    try {
      const outcome = await orchestrator.generateEdition({ date, trigger: 'manual-retry', force: false });
      const response: GenerateResponse = { edition: outcome.edition, duplicate: outcome.duplicate, message: outcome.message };
      return c.json(response, outcome.duplicate ? 200 : 201);
    } catch (error) {
      if (error instanceof OrchestratorError) {
        const status = error.code === 'VALIDATION' ? 400 : error.code === 'NOT_FOUND' ? 404 : error.code === 'CONFLICT' ? 409 : 500;
        return c.json<ApiError>(
          { error: error.message, code: error.code, ...(error.edition ? { edition: error.edition } : {}) },
          status as 400 | 404 | 409 | 500,
        );
      }
      return c.json<ApiError>({ error: 'Unexpected generation error.', code: 'GENERATION' }, 500);
    }
  });

  app.post('/api/admin/editions/:date/refresh-visuals', async (c) => {
    if (!requestIsAdmin(c, config)) {
      return c.json<ApiError>({ error: 'Admin authorization required.', code: 'UNAUTHORIZED' }, 401);
    }
    const date = isoDateOrNull(c.req.param('date'));
    if (!date) return c.json<ApiError>({ error: 'Invalid edition date. Use YYYY-MM-DD.', code: 'VALIDATION' }, 400);
    try {
      const outcome = await orchestrator.refreshVisuals(date);
      return c.json(outcome);
    } catch (error) {
      if (error instanceof OrchestratorError) {
        const status = error.code === 'VALIDATION' ? 400 : error.code === 'NOT_FOUND' ? 404 : error.code === 'CONFLICT' ? 409 : 500;
        return c.json<ApiError>(
          { error: error.message, code: error.code, ...(error.edition ? { edition: error.edition } : {}) },
          status as 400 | 404 | 409 | 500,
        );
      }
      console.error('[refresh-visuals] unexpected error', error);
      return c.json<ApiError>({ error: 'Unexpected error while refreshing visuals.', code: 'GENERATION' }, 500);
    }
  });

  // ── External cron trigger ─────────────────────────────────────────────────

  const runCronTrigger = async (c: Context) => {
    if (!requestIsCron(c, config)) {
      return c.json<ApiError>({ error: 'Cron authorization required.', code: 'UNAUTHORIZED' }, 401);
    }
    const result = await scheduler.triggerNow('cron');
    const current = store.getEditionByDate(result.editionDate);
    return c.json(
      {
        ...result,
        status: current?.status ?? 'missing',
        schedule: scheduler.state(),
      },
      result.action === 'failed' ? 500 : 200,
    );
  };

  app.post('/api/cron/trigger', runCronTrigger);

  // Vercel Cron (and most external schedulers) issue GET requests with the
  // CRON_SECRET as a bearer token or ?secret= query parameter.
  app.get('/api/cron/trigger', async (c) => {
    if (!requestIsCron(c, config)) {
      return c.json<ApiError>(
        { error: 'Use POST (or an authenticated GET) to trigger the daily scheduler check.', code: 'METHOD_NOT_ALLOWED' },
        405,
      );
    }
    return runCronTrigger(c);
  });

  // ── SEO endpoints ─────────────────────────────────────────────────────────

  app.get('/robots.txt', (c) => {
    const origin = new URL(c.req.url).origin;
    return c.text(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (c) => {
    const origin = new URL(c.req.url).origin;
    const editions = store.listEditionSummaries(100, 0);
    const urls: string[] = [`${origin}/`, `${origin}/archive`];
    for (const edition of editions) {
      urls.push(`${origin}/edition/${edition.publicationDate}`);
      for (const story of store.getEditionById(edition.id)?.stories ?? []) {
        urls.push(`${origin}/story/${story.id}`);
      }
    }
    const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((url) => `  <url><loc>${url}</loc></url>`)
      .join('\n')}\n</urlset>\n`;
    return c.body(body, 200, { 'content-type': 'application/xml; charset=utf-8' });
  });

  // ── Dynamic media (live-generated images) ─────────────────────────────────

  app.get(
    '/media/*',
    serveStatic({
      root: config.mediaDir,
      rewriteRequestPath: (requestPath) => requestPath.replace(/^\/media/, ''),
    }),
  );
  app.all('/media/*', (c) => c.text('Media not found.', 404));

  app.all('/api/*', (c) => c.json<ApiError>({ error: 'API route not found.', code: 'NOT_FOUND' }, 404));

  // ── Production SPA hosting ────────────────────────────────────────────────

  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();
    return serveStatic({ root: 'dist' })(c, next);
  });

  app.get('*', async (c) => {
    const indexPath = path.resolve(config.root, 'dist/index.html');
    try {
      await stat(indexPath);
      const html = await readFile(indexPath, 'utf8');
      return c.html(html);
    } catch {
      return c.text(
        'The Daily Chronicle API is running. Start the Vite dev server on http://localhost:5173 or build the frontend with "npm run build".',
        200,
      );
    }
  });

  app.onError((error, c) => {
    console.error('[http] unhandled error', error);
    if (c.req.path.startsWith('/api/')) {
      return c.json<ApiError>({ error: 'Internal server error.', code: 'INTERNAL' }, 500);
    }
    return c.text('Internal server error.', 500);
  });

  return app;
}
