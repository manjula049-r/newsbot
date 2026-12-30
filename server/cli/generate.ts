/**
 * Generate an edition from the command line:
 *   npm run generate -- --date 2026-12-29
 *   npm run generate -- --force
 * Regenerate only the visuals of an already-published edition:
 *   npm run generate -- --date 2026-12-29 --refresh-visuals
 * The same idempotency and validation rules apply as in the scheduler/API.
 */
import { mkdirSync } from 'node:fs';
import { loadConfig } from '../config.ts';
import { NewsStore } from '../store.ts';
import { seedStoreIfEmpty } from '../seed/index.ts';
import { NewsroomOrchestrator, OrchestratorError } from '../agents/orchestrator.ts';
import { editionDateFor, formatDateLong } from '../lib/time.ts';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  const prefixed = process.argv.find((value) => value.startsWith(`--${name}=`));
  return prefixed?.split('=').slice(1).join('=');
}

async function main(): Promise<void> {
  const config = loadConfig();
  mkdirSync(config.mediaDir, { recursive: true });
  mkdirSync(config.exportsDir, { recursive: true });
  const store = new NewsStore(config.databasePath);
  const seeded = seedStoreIfEmpty(store);
  store.recoverInterrupted();
  const orchestrator = new NewsroomOrchestrator(store, config);

  const date = arg('date') ?? editionDateFor(new Date(), config.timezone, config.publishAt);
  const force = process.argv.includes('--force');
  const refreshVisuals = process.argv.includes('--refresh-visuals');
  const visualLabel = config.images.configured ? `${config.images.provider}:${config.images.model}` : 'coded illustrations';
  if (refreshVisuals) {
    console.log(`${config.newspaperName} · regenerating visuals for ${formatDateLong(date)}`);
    console.log(`Visual Editor briefs: ${config.llm.configured ? `${config.llm.provider}:${config.llm.model}` : 'category directions only'} · Visuals: ${visualLabel}`);
  } else {
    console.log(`${config.newspaperName} · generating edition for ${formatDateLong(date)}`);
    console.log(`Writer: ${config.llm.configured ? `${config.llm.provider}:${config.llm.model}` : 'extractive fallback'} · Visuals: ${visualLabel}${seeded ? ' · starter archive loaded' : ''}`);
  }

  try {
    if (refreshVisuals) {
      const outcome = await orchestrator.refreshVisuals(date);
      console.log(outcome.message);
      for (const note of outcome.notes) console.log(`  note: ${note}`);
      for (const story of outcome.edition.stories) {
        console.log(`  ${story.rank}. [${story.category}] ${story.headline}`);
        console.log(`     ${story.image.imageType}: ${story.image.url}`);
      }
      console.log(`  Reader URL: ${config.appUrl}/edition/${date}`);
      store.close();
      process.exit(0);
    }
    const outcome = await orchestrator.generateEdition({
      date,
      force,
      trigger: process.argv.includes('--scheduled') ? 'scheduled' : 'cli',
    });
    console.log(outcome.message);
    if (outcome.duplicate) {
      console.log('Nothing changed: one edition per publication date.');
    } else {
      for (const story of outcome.edition.stories) {
        console.log(`  ${story.rank}. [${story.category}] ${story.headline} (${story.wordCount} words, ${story.sources.length} sources)`);
      }
      console.log(`  Reader URL: ${config.appUrl}/edition/${date}`);
    }
    store.close();
    process.exit(0);
  } catch (error) {
    if (error instanceof OrchestratorError) {
      console.error(`Generation failed [${error.code}]: ${error.message}`);
      if (error.edition?.runs?.length) {
        const failed = error.edition.runs.find((run) => run.status === 'failed');
        if (failed) console.error(`  Last failed stage: ${failed.stage} (${failed.agentName}) — ${failed.error}`);
      }
    } else {
      console.error(error);
    }
    store.close();
    process.exit(1);
  }
}

void main();
