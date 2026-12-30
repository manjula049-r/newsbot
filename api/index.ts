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
  type DownloadResult,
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
  let download: DownloadResult = { state: 'none' };
  if (blobStorageEnabled()) {
    download = await downloadSnapshot(config.databasePath);
    if (download.state === 'failed') {
      // Never fall through to seeding here: that would overwrite a real archive
      // just because Blob had a transient read error. Let the platform retry.
      throw new Error('Could not download the archive snapshot from Vercel Blob.');
    }
    if (download.state === 'downloaded') {
      console.log(`[vercel] archive snapshot loaded (${download.meta.uploadedAt.toISOString()})`);
    }
  }

  const store = new NewsStore(config.databasePath);
  let lastEtag = download.state === 'downloaded' ? download.meta.etag : '';

  if (download.state === 'none') {
    seedStoreIfEmpty(store);
    if (blobStorageEnabled()) {
      try {
        // overwrite:false so a concurrent cold start that already seeded the
        // archive cannot be clobbered by this instance's fresh copy.
        const uploaded = await uploadSnapshot(config.databasePath, { overwrite: false });
        lastEtag = uploaded?.etag ?? '';
      } catch (error) {
        // Another instance created the snapshot first — adopt its archive.
        store.close();
        const retry = await downloadSnapshot(config.databasePath);
        if (retry.state !== 'downloaded') throw error;
        store.reopen();
        lastEtag = retry.meta.etag;
      }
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
        try {
          const remote = await findSnapshot();
          if (!remote || remote.etag === lastEtag) return;
          const bytes = await fetchSnapshotBytes(remote.url);
          if (!bytes) return;
          store.close();
          await writeFile(config.databasePath, bytes);
          store.reopen();
          lastEtag = remote.etag;
        } catch (error) {
          // Keep serving from the local copy if Blob is briefly unreachable.
          console.error('[vercel] snapshot refresh failed; serving local copy', error);
        }
      },
      afterRequest: async ({ method, path: requestPath }) => {
        if (!blobStorageEnabled()) return;
        // Vercel Cron invokes the trigger with GET; admin mutations use POST.
        const mutatesArchive =
          (method === 'POST' && requestPath.startsWith('/api/admin/')) || requestPath === '/api/cron/trigger';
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
