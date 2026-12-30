import type { Edition } from '../../shared/types.ts';
import type { NewsStore } from '../store.ts';
import { edition20261227 } from './edition-2026-12-27.ts';
import { edition20261228 } from './edition-2026-12-28.ts';

/** Newest first. These are real, source-attributed editions from Dec. 27–28, 2026. */
export const seedEditions: Edition[] = [edition20261228, edition20261227];

/**
 * Load the starter archive only when the database has no editions.
 * Fresh live editions created later are never overwritten by the seed.
 */
export function seedStoreIfEmpty(store: NewsStore): boolean {
  if (store.countEditions() > 0) return false;
  for (const edition of [...seedEditions].reverse()) {
    store.importEdition(edition);
  }
  return true;
}
