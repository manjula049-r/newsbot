import { XMLParser } from 'fast-xml-parser';
import type { StoryCategory } from '../../shared/types.ts';

export interface FeedDefinition {
  id: string;
  publisher: string;
  url: string;
  categoryHint: StoryCategory | 'Auto';
  /** 1 = wire services, major national papers and broadcast networks; 2 = strong regional/niche. */
  tier: 1 | 2;
}

/**
 * News Research Agent's wire rack. All feeds are public RSS from established
 * newsrooms. A failing feed never blocks the edition: discovery continues with
 * the remaining sources and records the failure in the agent trace.
 */
export const FEEDS: FeedDefinition[] = [
  { id: 'npr-top', publisher: 'NPR', url: 'https://feeds.npr.org/1001/rss.xml', categoryHint: 'Auto', tier: 1 },
  { id: 'npr-politics', publisher: 'NPR', url: 'https://feeds.npr.org/1014/rss.xml', categoryHint: 'Politics', tier: 1 },
  { id: 'npr-business', publisher: 'NPR', url: 'https://feeds.npr.org/1006/rss.xml', categoryHint: 'Economy', tier: 1 },
  { id: 'npr-tech', publisher: 'NPR', url: 'https://feeds.npr.org/1019/rss.xml', categoryHint: 'Technology', tier: 1 },
  { id: 'npr-health', publisher: 'NPR', url: 'https://feeds.npr.org/1128/rss.xml', categoryHint: 'Health & Science', tier: 1 },
  { id: 'npr-world', publisher: 'NPR', url: 'https://feeds.npr.org/1004/rss.xml', categoryHint: 'World', tier: 1 },

  { id: 'bbc-us', publisher: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml', categoryHint: 'National', tier: 1 },
  { id: 'bbc-business', publisher: 'BBC News', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', categoryHint: 'Economy', tier: 1 },
  { id: 'bbc-tech', publisher: 'BBC News', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', categoryHint: 'Technology', tier: 1 },
  { id: 'bbc-health', publisher: 'BBC News', url: 'https://feeds.bbci.co.uk/news/health/rss.xml', categoryHint: 'Health & Science', tier: 1 },
  { id: 'bbc-science', publisher: 'BBC News', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', categoryHint: 'Environment', tier: 1 },

  { id: 'cnn-top', publisher: 'CNN', url: 'http://rss.cnn.com/rss/cnn_topstories.rss', categoryHint: 'Auto', tier: 1 },
  { id: 'cnn-world', publisher: 'CNN', url: 'http://rss.cnn.com/rss/cnn_world.rss', categoryHint: 'World', tier: 1 },

  { id: 'nbc-news', publisher: 'NBC News', url: 'https://feeds.nbcnews.com/nbcnews/public/news', categoryHint: 'Auto', tier: 1 },
  { id: 'nbc-politics', publisher: 'NBC News', url: 'https://feeds.nbcnews.com/nbcnews/public/politics', categoryHint: 'Politics', tier: 1 },
  { id: 'nbc-tech', publisher: 'NBC News', url: 'https://feeds.nbcnews.com/nbcnews/public/tech', categoryHint: 'Technology', tier: 1 },
  { id: 'nbc-health', publisher: 'NBC News', url: 'https://feeds.nbcnews.com/nbcnews/public/health', categoryHint: 'Health & Science', tier: 1 },

  { id: 'abc-top', publisher: 'ABC News', url: 'https://abcnews.go.com/abcnews/topstories', categoryHint: 'Auto', tier: 1 },

  { id: 'cbs-main', publisher: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/main', categoryHint: 'Auto', tier: 1 },
  { id: 'cbs-politics', publisher: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/politics', categoryHint: 'Politics', tier: 1 },
  { id: 'cbs-world', publisher: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/world', categoryHint: 'World', tier: 1 },
  { id: 'cbs-health', publisher: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/health', categoryHint: 'Health & Science', tier: 1 },
  { id: 'cbs-money', publisher: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/moneywatch', categoryHint: 'Economy', tier: 1 },
  { id: 'cbs-tech', publisher: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/tech', categoryHint: 'Technology', tier: 1 },

  { id: 'pbs-headlines', publisher: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/headlines', categoryHint: 'Auto', tier: 1 },
  { id: 'pbs-politics', publisher: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/politics', categoryHint: 'Politics', tier: 1 },
  { id: 'pbs-world', publisher: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/world', categoryHint: 'World', tier: 1 },
  { id: 'pbs-economy', publisher: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/economy', categoryHint: 'Economy', tier: 1 },
  { id: 'pbs-science', publisher: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/science', categoryHint: 'Health & Science', tier: 1 },

  { id: 'wsj-markets', publisher: 'The Wall Street Journal', url: 'https://feeds.a.dj.com/rss/RSSMarketsMain.xml', categoryHint: 'Economy', tier: 1 },
  { id: 'wsj-business', publisher: 'The Wall Street Journal', url: 'https://feeds.a.dj.com/rss/WSJcomUSBusiness.xml', categoryHint: 'Economy', tier: 1 },
  { id: 'wsj-world', publisher: 'The Wall Street Journal', url: 'https://feeds.a.dj.com/rss/RSSWorldNews.xml', categoryHint: 'World', tier: 1 },

  { id: 'politico-politics', publisher: 'Politico', url: 'https://rss.politico.com/politics-news.xml', categoryHint: 'Politics', tier: 1 },
  { id: 'politico-congress', publisher: 'Politico', url: 'https://rss.politico.com/congress.xml', categoryHint: 'Politics', tier: 1 },
  { id: 'the-hill', publisher: 'The Hill', url: 'https://thehill.com/feed/', categoryHint: 'Politics', tier: 1 },
  { id: 'propublica', publisher: 'ProPublica', url: 'https://www.propublica.org/feeds/propublica/main', categoryHint: 'Auto', tier: 1 },

  { id: 'nyt-home', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml', categoryHint: 'Auto', tier: 1 },
  { id: 'nyt-us', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/US.xml', categoryHint: 'National', tier: 1 },
  { id: 'nyt-politics', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml', categoryHint: 'Politics', tier: 1 },
  { id: 'nyt-business', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml', categoryHint: 'Economy', tier: 1 },
  { id: 'nyt-tech', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml', categoryHint: 'Technology', tier: 1 },
  { id: 'nyt-health', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Health.xml', categoryHint: 'Health & Science', tier: 1 },
  { id: 'nyt-science', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Science.xml', categoryHint: 'Health & Science', tier: 1 },
  { id: 'nyt-world', publisher: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', categoryHint: 'World', tier: 1 },

  { id: 'stat-news', publisher: 'STAT News', url: 'https://www.statnews.com/feed/', categoryHint: 'Health & Science', tier: 1 },
  { id: 'wapo-politics', publisher: 'The Washington Post', url: 'https://feeds.washingtonpost.com/rss/politics', categoryHint: 'Politics', tier: 1 },
  { id: 'wapo-national', publisher: 'The Washington Post', url: 'https://feeds.washingtonpost.com/rss/national', categoryHint: 'National', tier: 1 },
  { id: 'wapo-business', publisher: 'The Washington Post', url: 'https://feeds.washingtonpost.com/rss/business', categoryHint: 'Economy', tier: 1 },
];

export interface RawFeedItem {
  title: string;
  description: string;
  url: string;
  publishedAt: string | null;
  author?: string;
  imageUrl?: string;
  feedId: string;
  publisher: string;
  categoryHint: StoryCategory | 'Auto';
  tier: 1 | 2;
}

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  processEntities: true,
  htmlEntities: true,
  trimValues: true,
  parseTagValue: false,
  isArray: (_name, jpath) => {
    if (typeof jpath !== 'string') return false;
    return /(^|\.)(item|entry|media:content|media:thumbnail|category|link)$/.test(jpath);
  },
});

export function stripHtml(input: unknown): string {
  if (input == null) return '';
  const raw = typeof input === 'string' ? input : typeof input === 'object' && '#text' in (input as object) ? String((input as Record<string, unknown>)['#text'] ?? '') : '';
  return raw
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('#text' in obj) return textOf(obj['#text']);
    if ('@_href' in obj) return textOf(obj['@_href']);
  }
  return '';
}

function extractLink(item: Record<string, unknown>, baseUrl: string): string | null {
  const links = asArray(item.link);
  let fallback: string | null = null;
  for (const link of links) {
    if (typeof link === 'string' && link.trim()) {
      try {
        const resolved = new URL(link.trim(), baseUrl).toString();
        if (resolved.startsWith('http')) {
          // Prefer the canonical alternate link when Atom supplies several.
          if (!fallback) fallback = resolved;
        }
      } catch {
        // ignore malformed URL
      }
    } else if (link && typeof link === 'object') {
      const obj = link as Record<string, unknown>;
      const href = textOf(obj['@_href']);
      const rel = textOf(obj['@_rel']);
      if (href) {
        try {
          const resolved = new URL(href, baseUrl).toString();
          if (resolved.startsWith('http')) {
            if (!rel || rel === 'alternate') return resolved;
            if (!fallback) fallback = resolved;
          }
        } catch {
          // ignore
        }
      }
    }
  }
  if (fallback) return fallback;
  const guid = textOf(item.guid);
  if (guid.startsWith('http')) return guid;
  return null;
}

function extractImage(item: Record<string, unknown>, content: string): string | undefined {
  const queues: unknown[] = [item['media:content'], item['media:thumbnail'], item.enclosure, item['itunes:image']];
  for (const candidate of queues) {
    for (const entry of asArray(candidate)) {
      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const url = textOf(obj['@_url']);
        const type = textOf(obj['@_type']);
        const medium = textOf(obj['@_medium']);
        if (url && (/^https?:\/\//.test(url) || url.startsWith('//'))) {
          if (type && /audio|video/.test(type)) continue;
          if (medium && medium !== 'image') continue;
          return url.startsWith('//') ? `https:${url}` : url;
        }
      }
    }
  }
  const html = String(content ?? '');
  const match = /<img[^>]+src=["']([^"']+)["']/i.exec(html);
  if (match?.[1]) return match[1].startsWith('//') ? `https:${match[1]}` : match[1];
  return undefined;
}

function normalizeDate(value: unknown): string | null {
  const raw = textOf(value);
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  // Guard against absurd future timestamps occasionally found in feeds.
  const now = Date.now();
  if (date.getTime() > now + 12 * 3600_000) {
    return new Date(now).toISOString();
  }
  return date.toISOString();
}

export function parseFeed(xmlText: string, feed: FeedDefinition): RawFeedItem[] {
  const parsed = xml.parse(xmlText) as Record<string, unknown>;
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const atom = parsed.feed as Record<string, unknown> | undefined;
  const items = channel ? asArray(channel.item) : atom ? asArray(atom.entry) : [];
  const itemsOut: RawFeedItem[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const title = stripHtml(textOf(item.title));
    if (!title) continue;
    const link = extractLink(item, feed.url);
    if (!link) continue;
    const rawContent = item['content:encoded'] ?? item.content ?? item.description ?? item.summary ?? '';
    const description = stripHtml(item.description ?? item.summary ?? item['content:encoded'] ?? item.content ?? '');
    const imageUrl = extractImage(item, String(rawContent));
    const author = stripHtml(textOf(item.author ?? item['dc:creator'] ?? ''));
    itemsOut.push({
      title: title.slice(0, 240),
      description: description.slice(0, 1600),
      url: link,
      publishedAt: normalizeDate(item.pubDate ?? item.published ?? item.updated ?? item.date),
      author: author || undefined,
      imageUrl,
      feedId: feed.id,
      publisher: feed.publisher,
      categoryHint: feed.categoryHint,
      tier: feed.tier,
    });
  }
  return itemsOut;
}

export interface FeedFetchResult {
  feed: FeedDefinition;
  ok: boolean;
  items: RawFeedItem[];
  error?: string;
  durationMs: number;
}

const USER_AGENT =
  'Mozilla/5.0 (compatible; DailyChronicleNewsbot/1.0; +https://thedailychronicle.example/about) news-research';

async function fetchOneFeed(feed: FeedDefinition, timeoutMs: number): Promise<FeedFetchResult> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(feed.url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (text.length < 200) throw new Error('Empty or blocked feed response');
    const items = parseFeed(text, feed);
    if (items.length === 0) throw new Error('No items could be parsed');
    return { feed, ok: true, items, durationMs: Date.now() - started };
  } catch (error) {
    const message = error instanceof Error ? (error.name === 'AbortError' ? 'Timed out' : error.message) : String(error);
    return { feed, ok: false, items: [], error: message, durationMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch every configured feed concurrently in modest batches. */
export async function fetchAllFeeds(options: { timeoutMs?: number; batchSize?: number } = {}): Promise<FeedFetchResult[]> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const batchSize = options.batchSize ?? 12;
  const results: FeedFetchResult[] = [];
  for (let i = 0; i < FEEDS.length; i += batchSize) {
    const batch = FEEDS.slice(i, i + batchSize);
    results.push(...(await Promise.all(batch.map((feed) => fetchOneFeed(feed, timeoutMs)))));
  }
  return results;
}
