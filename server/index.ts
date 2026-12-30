import { mkdirSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { loadConfig } from './config.ts';
import { NewsStore } from './store.ts';
import { seedStoreIfEmpty } from './seed/index.ts';
import { DailyScheduler } from './scheduler.ts';
import { NewsroomOrchestrator } from './agents/orchestrator.ts';
import { createApp } from './app.ts';
import { FEEDS } from './providers/feeds.ts';

async function main(): Promise<void> {
  const config = loadConfig();
  mkdirSync(config.mediaDir, { recursive: true });
  mkdirSync(config.exportsDir, { recursive: true });

  const store = new NewsStore(config.databasePath);
  const seeded = seedStoreIfEmpty(store);
  const recovered = store.recoverInterrupted();
  const orchestrator = new NewsroomOrchestrator(store, config);

  const scheduler = new DailyScheduler(store, config, async (editionDate, trigger) => {
    console.log(`[scheduler] ${trigger}: generating edition for ${editionDate}`);
    const outcome = await orchestrator.generateEdition({ date: editionDate, trigger });
    console.log(`[scheduler] ${outcome.message}`);
    return outcome.edition;
  });

  const app = createApp({ config, store, orchestrator, scheduler });
  scheduler.start();

  const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
    console.log('');
    console.log(`  ${config.newspaperName} — Newsroom server`);
    console.log(`  ────────────────────────────────────────────────`);
    console.log(`  API:        http://localhost:${info.port}/api/health`);
    console.log(`  Reader UI:  ${process.env.NODE_ENV === 'production' ? `http://localhost:${info.port}` : 'http://localhost:5173 (Vite)'}`);
    console.log(`  Schedule:   ${config.publishAt} ${config.timezone} (${config.schedulerEnabled ? 'enabled' : 'paused'})`);
    console.log(`  Archive:    ${store.stats().editions} editions · ${store.stats().stories} stories${seeded ? ' (seeded starter archive)' : ''}`);
    console.log(`  Research:   ${FEEDS.length} RSS feeds${config.newsApiKey ? ' + NewsAPI' : ''}${config.searchApiKey ? ` + ${config.searchProvider}` : ''}`);
    console.log(`  Writer:     ${config.llm.configured ? `${config.llm.provider}:${config.llm.model}` : 'extractive fallback (no LLM key)'}`);
    console.log(`  Visuals:    ${config.images.configured ? `${config.images.provider}:${config.images.model}` : 'coded editorial illustrations (no image provider)'}`);
    if (recovered.editions > 0) console.log(`  Recovered:  ${recovered.editions} interrupted edition(s), ${recovered.runs} agent run(s)`);
    console.log('');
  });

  const shutdown = (signal: string): void => {
    console.log(`\n[server] ${signal} received; shutting down.`);
    scheduler.stop();
    server.close(() => {
      store.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[server] failed to start:', error);
  process.exit(1);
});
