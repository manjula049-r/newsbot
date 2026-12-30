import test from 'node:test';
import assert from 'node:assert/strict';
import { NewsStore } from './store.ts';
import { DailyScheduler } from './scheduler.ts';
import { loadConfig } from './config.ts';
import { seedStoreIfEmpty } from './seed/index.ts';
import { NewsroomOrchestrator, OrchestratorError } from './agents/orchestrator.ts';
import { edition20261228 } from './seed/edition-2026-12-28.ts';
import { buildEditionPdf } from './pdf.ts';

test('starter archive seeds two editions and stays idempotent', () => {
  const store = new NewsStore(':memory:');
  assert.equal(seedStoreIfEmpty(store), true);
  assert.equal(seedStoreIfEmpty(store), false);
  const editions = store.listEditions('published');
  assert.deepEqual(editions.map((edition) => edition.publicationDate), ['2026-12-28', '2026-12-27']);
  for (const edition of editions) {
    assert.equal(edition.stories.length, 6);
    assert.deepEqual(edition.stories.map((story) => story.rank), [1, 2, 3, 4, 5, 6]);
    assert.ok(edition.stories.every((story) => story.sources.length >= 1));
    assert.ok(edition.stories.every((story) => story.image.imageType === 'ai_illustration'));
    assert.ok(edition.stories.every((story) => story.image.caption.startsWith('AI-generated illustration:')));
    assert.equal(new Set(edition.stories.map((story) => story.category)).size >= 5, true);
  }
  assert.equal(store.getPublicationByEditionId('ed-2026-12-28')?.pageUrl, '/edition/2026-12-28');
  store.close();
});

test('published editions are never regenerated or duplicated for the same date', async () => {
  const store = new NewsStore(':memory:');
  seedStoreIfEmpty(store);
  const config = loadConfig();
  const orchestrator = new NewsroomOrchestrator(store, config);
  const outcome = await orchestrator.generateEdition({ date: '2026-12-28', force: true });
  assert.equal(outcome.duplicate, true);
  assert.equal(outcome.edition.id, edition20261228.id);
  assert.equal(store.listEditions('published').length, 2);

  await assert.rejects(
    () => orchestrator.generateEdition({ date: '2099-01-01' }),
    (error: unknown) => error instanceof OrchestratorError && error.code === 'VALIDATION',
  );
  await assert.rejects(
    () => orchestrator.generateEdition({ date: '2026-02-30' }),
    (error: unknown) => error instanceof OrchestratorError && error.code === 'VALIDATION',
  );
  store.close();
});

test('scheduler triggers once for a new calendar date and then recognises the existing edition', async () => {
  const store = new NewsStore(':memory:');
  const config = { ...loadConfig(), schedulerEnabled: true, publishAt: '00:00', timezone: 'America/New_York' };
  let calls = 0;
  const scheduler = new DailyScheduler(
    store,
    config,
    async (editionDate) => {
      calls += 1;
      if (!store.getEditionByDate(editionDate)) {
        const edition = store.createEditionSkeleton({ publicationDate: editionDate, timezone: config.timezone, trigger: 'test' });
        store.replaceStories(edition.id, []);
        store.updateEdition(edition.id, { status: 'published', publishedAt: new Date().toISOString() });
      }
      return store.getEditionByDate(editionDate)!;
    },
    { autoStart: false },
  );

  const justAfterMidnight = new Date('2026-12-29T05:00:30Z');
  const first = await scheduler.runCheck('test', justAfterMidnight);
  assert.equal(first.action, 'generated');
  assert.equal(first.editionDate, '2026-12-29');
  assert.equal(calls, 1);

  const second = await scheduler.runCheck('test', new Date('2026-12-29T05:01:00Z'));
  assert.equal(second.action, 'exists');
  assert.equal(calls, 1, 'duplicate scheduler tick must not start a second generation');

  // The same instant in UTC on the next day is still Dec 29 in New York (EST is UTC-5).
  assert.equal(scheduler.state(justAfterMidnight).editionDate, '2026-12-29');
  assert.equal(scheduler.state(new Date('2026-12-30T04:59:59Z')).editionDate, '2026-12-29');
  assert.equal(scheduler.state(new Date('2026-12-30T05:00:00Z')).editionDate, '2026-12-30');
  store.close();
});

test('edition PDF renders a complete, multi-page edition', async () => {
  const pdf = await buildEditionPdf(edition20261228, loadConfig());
  assert.ok(pdf.length > 20_000, `expected a substantive PDF, got ${pdf.length} bytes`);
  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
  const text = pdf.toString('latin1');
  const pageCount = (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  assert.ok(pageCount >= 7, `expected front page, five story pages and credits, got ${pageCount}`);
});
