import type { AppConfig } from '../config.ts';
import type { RawFeedItem } from './feeds.ts';

function hostnameToPublisher(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    const known: Record<string, string> = {
      'apnews.com': 'Associated Press',
      'reuters.com': 'Reuters',
      'npr.org': 'NPR',
      'bbc.com': 'BBC News',
      'bbc.co.uk': 'BBC News',
      'nytimes.com': 'The New York Times',
      'washingtonpost.com': 'The Washington Post',
      'wsj.com': 'The Wall Street Journal',
      'cnn.com': 'CNN',
      'nbcnews.com': 'NBC News',
      'abcnews.go.com': 'ABC News',
      'cbsnews.com': 'CBS News',
      'pbs.org': 'PBS NewsHour',
      'theguardian.com': 'The Guardian',
      'politico.com': 'Politico',
      'thehill.com': 'The Hill',
      'propublica.org': 'ProPublica',
      'statnews.com': 'STAT News',
      'usatoday.com': 'USA Today',
      'bloomberg.com': 'Bloomberg',
      'ft.com': 'Financial Times',
      'axios.com': 'Axios',
      'time.com': 'TIME',
    };
    for (const [domain, name] of Object.entries(known)) {
      if (host === domain || host.endsWith(`.${domain}`)) return name;
    }
    return host
      .split('.')
      .slice(0, -1)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  } catch {
    return 'Unknown publisher';
  }
}

interface NewsApiResponse {
  status?: string;
  articles?: Array<{
    source?: { name?: string };
    author?: string | null;
    title?: string | null;
    description?: string | null;
    url?: string | null;
    publishedAt?: string | null;
    content?: string | null;
  }>;
}

/** Optional NewsAPI top-headlines supplement. Failures are non-fatal. */
export async function fetchNewsApi(config: AppConfig): Promise<RawFeedItem[]> {
  if (!config.newsApiKey) return [];
  const url = new URL('https://newsapi.org/v2/top-headlines');
  url.searchParams.set('country', 'us');
  url.searchParams.set('pageSize', '60');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { 'x-api-key': config.newsApiKey } });
    if (!response.ok) throw new Error(`NewsAPI HTTP ${response.status}`);
    const data = (await response.json()) as NewsApiResponse;
    return (data.articles ?? [])
      .filter((article) => article.title && article.url && article.title !== '[Removed]')
      .map((article) => {
        const urlString = article.url as string;
        const known = new Set(['Associated Press', 'Reuters', 'NPR', 'BBC News', 'CNN', 'NBC News', 'ABC News', 'CBS News', 'The Washington Post', 'The Wall Street Journal', 'The New York Times', 'Politico', 'The Hill', 'Bloomberg', 'Financial Times', 'USA Today', 'PBS NewsHour']);
        const publisher = article.source?.name?.trim() || hostnameToPublisher(urlString);
        return {
          title: article.title as string,
          description: `${article.description ?? ''} ${article.content ?? ''}`.trim().slice(0, 1600),
          url: urlString,
          publishedAt: article.publishedAt ?? null,
          author: article.author ?? undefined,
          feedId: 'newsapi',
          publisher,
          categoryHint: 'Auto' as const,
          tier: known.has(publisher) || known.has(hostnameToPublisher(urlString)) ? (1 as const) : (2 as const),
        };
      });
  } finally {
    clearTimeout(timer);
  }
}

interface TavilyResponse {
  results?: Array<{
    title?: string;
    url?: string;
    content?: string;
    published_date?: string;
  }>;
}

/** Optional web-search supplement (Tavily). Gives the researcher broader crawl coverage. */
export async function fetchSearchSupplement(config: AppConfig, editionDate: string): Promise<RawFeedItem[]> {
  if (!config.searchApiKey) return [];
  if (config.searchProvider !== 'tavily') return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.searchApiKey}` },
      body: JSON.stringify({
        query: `most important US news today ${editionDate} politics economy technology health climate courts`,
        topic: 'news',
        days: 2,
        max_results: 25,
        search_depth: 'basic',
        include_answer: false,
      }),
    });
    if (!response.ok) throw new Error(`Tavily HTTP ${response.status}`);
    const data = (await response.json()) as TavilyResponse;
    return (data.results ?? [])
      .filter((result) => result.title && result.url)
      .map((result) => ({
        title: result.title as string,
        description: (result.content ?? '').slice(0, 1600),
        url: result.url as string,
        publishedAt: result.published_date ?? null,
        feedId: 'web-search',
        publisher: hostnameToPublisher(result.url as string),
        categoryHint: 'Auto' as const,
        tier: 2 as const,
      }));
  } finally {
    clearTimeout(timer);
  }
}
