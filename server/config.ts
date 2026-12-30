import { existsSync } from 'node:fs';
import path from 'node:path';
import { loadEnvFile } from 'node:process';
import type { NewsroomConfig } from '../shared/types.ts';

const ROOT = process.cwd();

for (const file of ['.env.local', '.env']) {
  const full = path.join(ROOT, file);
  if (existsSync(full)) {
    try {
      loadEnvFile(full);
    } catch {
      // A malformed optional env file should not prevent the server from starting.
    }
  }
}

function str(name: string, fallback = ''): string {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? fallback : value.trim();
}

function bool(name: string, fallback: boolean): boolean {
  const raw = str(name, '').toLowerCase();
  if (!raw) return fallback;
  return !['false', '0', 'off', 'no'].includes(raw);
}

export type LlmProvider = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'deepseek' | 'groq' | 'ollama' | 'none';
export type ImageProvider = 'openai' | 'gemini' | 'pollinations' | 'none';

export interface LlmSettings {
  provider: LlmProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  configured: boolean;
}

export interface ImageSettings {
  provider: ImageProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  configured: boolean;
}

export interface AppConfig {
  root: string;
  port: number;
  appUrl: string;
  newspaperName: string;
  timezone: string;
  publishAt: string;
  schedulerEnabled: boolean;
  adminToken: string;
  cronSecret: string;
  databasePath: string;
  mediaDir: string;
  exportsDir: string;
  publicDir: string;
  llm: LlmSettings;
  images: ImageSettings;
  newsApiKey: string;
  searchApiKey: string;
  searchProvider: string;
}

function resolveLlm(): LlmSettings {
  const requested = str('LLM_PROVIDER', 'auto').toLowerCase();
  let provider: LlmProvider;
  let apiKey = str('LLM_API_KEY');

  if (requested !== 'auto') {
    provider = (['openai', 'anthropic', 'gemini', 'openrouter', 'deepseek', 'groq', 'ollama', 'none'].includes(requested)
      ? requested
      : 'none') as LlmProvider;
  } else if (apiKey) {
    provider = 'openai';
  } else if (str('OPENAI_API_KEY')) {
    provider = 'openai';
    apiKey = str('OPENAI_API_KEY');
  } else if (str('ANTHROPIC_API_KEY')) {
    provider = 'anthropic';
    apiKey = str('ANTHROPIC_API_KEY');
  } else if (str('GEMINI_API_KEY') || str('GOOGLE_API_KEY')) {
    provider = 'gemini';
    apiKey = str('GEMINI_API_KEY') || str('GOOGLE_API_KEY');
  } else if (str('OPENROUTER_API_KEY')) {
    provider = 'openrouter';
    apiKey = str('OPENROUTER_API_KEY');
  } else if (str('DEEPSEEK_API_KEY')) {
    provider = 'deepseek';
    apiKey = str('DEEPSEEK_API_KEY');
  } else if (str('GROQ_API_KEY')) {
    provider = 'groq';
    apiKey = str('GROQ_API_KEY');
  } else if (str('OLLAMA_BASE_URL')) {
    provider = 'ollama';
  } else {
    provider = 'none';
  }

  if (!apiKey && provider !== 'ollama' && provider !== 'none') {
    const keyByProvider: Record<string, string> = {
      openai: 'OPENAI_API_KEY',
      anthropic: 'ANTHROPIC_API_KEY',
      gemini: 'GEMINI_API_KEY',
      openrouter: 'OPENROUTER_API_KEY',
      deepseek: 'DEEPSEEK_API_KEY',
      groq: 'GROQ_API_KEY',
    };
    apiKey = str(keyByProvider[provider] ?? 'LLM_API_KEY') || (provider === 'gemini' ? str('GOOGLE_API_KEY') : '');
  }

  const defaults: Record<LlmProvider, { baseUrl: string; model: string }> = {
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
    anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-20250514' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-flash-lite-latest' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4.1-mini' },
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
    ollama: { baseUrl: str('OLLAMA_BASE_URL', 'http://localhost:11434') + '/v1', model: 'llama3.1' },
    none: { baseUrl: '', model: '' },
  };
  const fallback = defaults[provider];
  return {
    provider,
    apiKey,
    baseUrl: str('LLM_BASE_URL', fallback.baseUrl).replace(/\/+$/, ''),
    model: str('LLM_MODEL', fallback.model),
    configured: provider !== 'none' && (provider === 'ollama' || Boolean(apiKey)),
  };
}

function resolveImages(): ImageSettings {
  const requested = str('IMAGE_PROVIDER', 'auto').toLowerCase();
  let provider: ImageProvider;
  let apiKey = str('IMAGE_API_KEY');
  if (requested === 'auto') {
    if (apiKey) provider = 'openai';
    else if (str('OPENAI_API_KEY')) {
      provider = 'openai';
      apiKey = str('OPENAI_API_KEY');
    } else if (str('GEMINI_API_KEY') || str('GOOGLE_API_KEY')) {
      provider = 'gemini';
      apiKey = str('GEMINI_API_KEY') || str('GOOGLE_API_KEY');
    } else provider = 'none';
  } else {
    provider = (['openai', 'gemini', 'pollinations', 'none'].includes(requested) ? requested : 'none') as ImageProvider;
    if (!apiKey && provider !== 'pollinations') {
      apiKey = provider === 'gemini' ? str('GEMINI_API_KEY') || str('GOOGLE_API_KEY') : str('OPENAI_API_KEY');
    }
  }
  const defaults: Record<ImageProvider, { baseUrl: string; model: string }> = {
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash-image' },
    pollinations: { baseUrl: 'https://image.pollinations.ai/prompt', model: 'flux' },
    none: { baseUrl: '', model: '' },
  };
  const fallback = defaults[provider];
  return {
    provider,
    apiKey,
    baseUrl: str('IMAGE_BASE_URL', fallback.baseUrl).replace(/\/+$/, ''),
    model: str('IMAGE_MODEL', fallback.model),
    configured: provider === 'pollinations' || (provider !== 'none' && Boolean(apiKey)),
  };
}

export function loadConfig(): AppConfig {
  const root = ROOT;
  // Vercel's filesystem is read-only except for /tmp, which is ephemeral.
  // Persistent state lives in Vercel Blob (see server/lib/blob.ts).
  const serverless = Boolean(process.env.VERCEL);
  return {
    root,
    port: Number(str('PORT', '8787')),
    appUrl: str('APP_URL', `http://localhost:${str('PORT', '8787')}`).replace(/\/+$/, ''),
    newspaperName: str('NEWSPAPER_NAME', 'The Daily Chronicle'),
    timezone: str('PUBLICATION_TIMEZONE', 'America/New_York'),
    publishAt: str('PUBLISH_AT', '00:00'),
    schedulerEnabled: bool('SCHEDULER_ENABLED', true),
    adminToken: str('ADMIN_TOKEN'),
    cronSecret: str('CRON_SECRET'),
    databasePath: path.resolve(root, str('DATABASE_PATH', serverless ? '/tmp/newsbot.db' : 'data/newsbot.db')),
    mediaDir: path.resolve(root, str('MEDIA_DIR', serverless ? '/tmp/media' : 'data/media')),
    exportsDir: path.resolve(root, str('EXPORTS_DIR', serverless ? '/tmp/exports' : 'data/exports')),
    publicDir: path.resolve(root, 'public'),
    llm: resolveLlm(),
    images: resolveImages(),
    newsApiKey: str('NEWSAPI_KEY'),
    searchApiKey: str('SEARCH_API_KEY'),
    searchProvider: str('SEARCH_PROVIDER', 'tavily'),
  };
}

export function publicConfig(config: AppConfig, feedCount: number): NewsroomConfig {
  return {
    newspaperName: config.newspaperName,
    timezone: config.timezone,
    publishAt: config.publishAt,
    llm: {
      provider: config.llm.provider,
      configured: config.llm.configured,
      model: config.llm.configured ? config.llm.model : null,
    },
    images: {
      provider: config.images.provider,
      configured: config.images.configured,
      model: config.images.configured ? config.images.model : null,
    },
    discovery: {
      rssFeeds: feedCount,
      extraProviders: [
        ...(config.newsApiKey ? ['NewsAPI'] : []),
        ...(config.searchApiKey ? [config.searchProvider] : []),
      ],
    },
    adminProtected: Boolean(config.adminToken),
    cronProtected: Boolean(config.cronSecret),
  };
}
