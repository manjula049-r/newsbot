import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { del, list, put } from '@vercel/blob';

/**
 * Vercel Blob persistence helpers.
 *
 * On Vercel the local filesystem is ephemeral, so:
 *  - the SQLite archive is stored as a single blob snapshot that is downloaded
 *    on cold start and uploaded after every mutating request;
 *  - live-generated images are uploaded to Blob and referenced by their public
 *    object URL instead of `/media/...`.
 *
 * Locally (no BLOB_READ_WRITE_TOKEN) every helper falls back to local disk so
 * the normal development and production server paths are unchanged.
 */

export const SNAPSHOT_PATHNAME = 'newsbot/newsbot.db';

export function blobStorageEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export interface RemoteSnapshot {
  url: string;
  uploadedAt: Date;
  etag: string;
}

export async function storeMediaBlob(
  pathname: string,
  body: Buffer | string,
  contentType: string,
): Promise<string | null> {
  if (!blobStorageEnabled()) return null;
  try {
    const blob = await put(pathname, body, {
      access: 'public',
      addRandomSuffix: true,
      contentType,
    });
    return blob.url;
  } catch (error) {
    console.error('[blob] media upload failed; falling back to local file', error);
    return null;
  }
}

export async function deleteMediaBlob(url: string): Promise<void> {
  if (!blobStorageEnabled() || !/^https:\/\//i.test(url)) return;
  try {
    await del(url);
  } catch {
    // Stale media cleanup must never fail a request.
  }
}

/**
 * Look up the archive snapshot in Blob. Returns null only when Blob answered
 * successfully and there is genuinely no snapshot yet; transport/API errors
 * are thrown so callers never mistake a failed lookup for an empty archive
 * (which would re-seed and overwrite real editions).
 */
export async function findSnapshot(): Promise<RemoteSnapshot | null> {
  if (!blobStorageEnabled()) return null;
  const result = await list({ prefix: SNAPSHOT_PATHNAME, limit: 100 });
  const blob = result.blobs.find((entry) => entry.pathname === SNAPSHOT_PATHNAME);
  if (!blob) return null;
  return { url: blob.url, uploadedAt: blob.uploadedAt, etag: blob.etag };
}

export async function fetchSnapshotBytes(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
}

export type DownloadResult =
  | { state: 'none' }
  | { state: 'downloaded'; meta: RemoteSnapshot }
  | { state: 'failed'; meta: RemoteSnapshot };

/** Download the latest remote archive into `dest`. */
export async function downloadSnapshot(dest: string): Promise<DownloadResult> {
  const meta = await findSnapshot();
  if (!meta) return { state: 'none' };
  const bytes = await fetchSnapshotBytes(meta.url);
  if (!bytes) return { state: 'failed', meta };
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  return { state: 'downloaded', meta };
}

/**
 * Upload the local archive file as the new remote snapshot.
 * Pass overwrite:false for a first-time seed so concurrent cold starts cannot
 * clobber an archive that another instance just created.
 */
export async function uploadSnapshot(src: string, options: { overwrite?: boolean } = {}): Promise<RemoteSnapshot | null> {
  if (!blobStorageEnabled()) return null;
  const data = await readFile(src);
  await put(SNAPSHOT_PATHNAME, data, {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: options.overwrite ?? true,
    contentType: 'application/octet-stream',
  });
  return findSnapshot();
}
