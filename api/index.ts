import { mkdir, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { handle } from '@hono/node-server/vercel';
import { loadConfig } from '../server/config.ts';
import { NewsStore } from '../server/store.ts';
import { seedStoreIfEmpty } from '../server/seed/index.ts';
import { DailyScheduler } from '../server/scheduler.ts';
import { NewsroomOrchestrator } from '../server/agents/orchestrator.ts';
import { createApp } from '../server/app.ts';
import {
  blobStorageEnabled,
  downloadSnapshot,
  fetchSnapshotBytes,
  findSnapshot,
  uploadSnapshot,
} from '../server/lib/blob.ts';

/**
 * Vercel serverless entry point for The Daily Chronicle.
 *
 * Vercel functions have a read-only filesystem (except an ephemeral /tmp), so
 * this entry keeps the synchronous SQLite-backed store on /tmp and mirrors the
 * database to Vercel Blob:
 *   - cold start: download the latest snapshot (or seed a new archive and upload it);
 *   - before each request: refresh if another instance uploaded a newer snapshot;
 *   - after admin/cron mutations: upload the updated snapshot;
 *   - live-generated images are uploaded to Vercel Blob by the orchestrator.
 * The long-running in-process scheduler from `server/index.ts` is replaced by
 * Vercel Cron (see vercel.json), which calls GET /api/cron/trigger.
 */

let listenerPromise: Promise<ReturnType<typeof handle>> | null = null;

async function boot(): Promise<ReturnType<typeof handle>> {
  const config = loadConfig();
  await mkdir(config.mediaDir, { recursive: true });
  await mkdir(config.exportsDir, { recursive: true });
  await mkdir(path.dirname(config.databasePath), { recursive: true });

  // Pull the shared archive when one exists; otherwise create + seed locally.
  const downloaded = await downloadSnapshot(config.databasePath);
  const store = new NewsStore(config.databasePath);
  let lastEtag = downloaded?.etag ?? '';

  if (!downloaded) {
    const seeded = seedStoreIfEmpty(store);
    if (seeded && blobStorageEnabled()) {
      const uploaded = await uploadSnapshot(config.databasePath);
      lastEtag = uploaded?.etag ?? '';
    }
  }

  const recovered = store.recoverInterrupted();
  if (recovered.editions > 0) console.log(`[vercel] recovered ${recovered.editions} interrupted edition(s)`);

  const orchestrator = new NewsroomOrchestrator(store, config);
  const scheduler = new DailyScheduler(store, config, async (editionDate, trigger) => {
    console.log(`[cron] ${trigger}: generating edition for ${editionDate}`);
    const outcome = await orchestrator.generateEdition({ date: editionDate, trigger });
    console.log(`[cron] ${outcome.message}`);
    return outcome.edition;
  });

  const app = createApp({
    config,
    store,
    orchestrator,
    scheduler,
    hooks: {
      beforeRequest: async () => {
        if (!blobStorageEnabled()) return;
        const remote = await findSnapshot();
        if (!remote || remote.etag === lastEtag) return;
        const bytes = await fetchSnapshotBytes(remote.url);
        if (!bytes) return;
        store.close();
        await writeFile(config.databasePath, bytes);
        store.reopen();
        lastEtag = remote.etag;
      },
      afterRequest: async ({ method, path: requestPath }) => {
        if (!blobStorageEnabled() || method !== 'POST') return;
        const mutatesArchive = requestPath.startsWith('/api/admin/') || requestPath === '/api/cron/trigger';
        if (!mutatesArchive) return;
        const uploaded = await uploadSnapshot(config.databasePath);
        if (uploaded) lastEtag = uploaded.etag;
      },
    },
  });

  return handle(app);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (!listenerPromise) {
      listenerPromise = boot().catch((error) => {
        listenerPromise = null;
        throw error;
      });
    }
    const listener = await listenerPromise;
    await listener(req, res);
  } catch (error) {
    console.error('[vercel] request failed', error);
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
    }
    res.end(JSON.stringify({ error: 'Internal server error.', code: 'INTERNAL' }));
  }
}
