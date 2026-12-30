/** Fetches and cleans the readable body text of a source article for the research dossier. */

const STRIP_BLOCKS =
  /<(script|style|noscript|svg|iframe|form|nav|header|footer|aside|figure|figcaption|button|select|template)[^>]*>[\s\S]*?<\/\1>/gi;

const BOILERPLATE =
  /(cookie|subscribe|newsletter|sign up|sign in|log in|advertisement|all rights reserved|privacy policy|terms of (use|service)|share this|follow us|download the app|we use cookies|enable javascript|your browser|already a subscriber|become a member|support our journalism|donate)/i;

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;|&#8212;|&#x2014;/gi, '—')
    .replace(/&ndash;|&#8211;|&#x2013;/gi, '–')
    .replace(/&rsquo;|&#8217;|&#x2019;/gi, '’')
    .replace(/&lsquo;|&#8216;|&#x2018;/gi, '‘')
    .replace(/&ldquo;|&#8220;|&#x201C;/gi, '“')
    .replace(/&rdquo;|&#8221;|&#x201D;/gi, '”')
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

function cleanInline(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function dedupeSentences(paragraphs: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const paragraph of paragraphs) {
    const key = paragraph.slice(0, 120).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(paragraph);
  }
  return output;
}

export function extractArticleText(html: string, url: string): string {
  if (!html) return '';
  // Prefer JSON-LD articleBody when present: it is usually the cleanest full text.
  const jsonLdBlocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  const jsonBodies: string[] = [];
  for (const match of jsonLdBlocks) {
    try {
      const parsed = JSON.parse(match[1].trim()) as unknown;
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        const obj = node as Record<string, unknown>;
        if (typeof obj.articleBody === 'string' && obj.articleBody.length > 500) {
          jsonBodies.push(obj.articleBody);
        }
        if (Array.isArray(obj['@graph'])) queue.push(...obj['@graph']);
      }
    } catch {
      // malformed JSON-LD is common; fall back to paragraph extraction
    }
  }

  let working = html.replace(STRIP_BLOCKS, ' ');
  const articleMatch = /<article[^>]*>([\s\S]*?)<\/article>/i.exec(working);
  if (articleMatch?.[1] && articleMatch[1].replace(/<[^>]+>/g, '').length > 1200) {
    working = articleMatch[1];
  }
  const bodyMatch = /<div[^>]+(?:itemprop|class|id)=["'][^"']*(?:article-body|articleBody|article__body|story-body|entry-content|post-content|rich-text)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(
    working,
  );
  const candidateHtml = bodyMatch?.[1] && bodyMatch[1].length > 800 ? bodyMatch[1] : working;

  const paragraphs = [...candidateHtml.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi)]
    .map((m) => cleanInline(m[1]))
    .filter((text) => text.length >= 55 && text.length <= 2200)
    .filter((text) => !BOILERPLATE.test(text))
    .filter((text) => (text.match(/[.!?]/g) ?? []).length >= 1 || text.length > 120);

  let answer = dedupeSentences(paragraphs).join('\n\n');
  if (jsonBodies.length > 0) {
    const jsonText = decodeEntities(jsonBodies.sort((a, b) => b.length - a.length)[0])
      .replace(/\s+/g, ' ')
      .trim();
    if (jsonText.length > answer.length * 0.8 || answer.length < 600) answer = jsonText;
  }
  // Remove any leftover tracking/script text and cap for the dossier window.
  answer = answer.replace(/\{[^{}]*"[a-z_]+"\s*:[^{}]*\}/gi, ' ').replace(/\s+/g, ' ').trim();
  if (answer.length > 6500) {
    const cut = answer.slice(0, 6500);
    const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
    answer = lastStop > 3000 ? cut.slice(0, lastStop + 1) : `${cut}…`;
  }
  void url;
  return answer;
}

export interface FetchedSourceText {
  url: string;
  ok: boolean;
  text: string;
  error?: string;
}

export async function fetchArticleText(url: string, timeoutMs = 9000): Promise<FetchedSourceText> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = response.headers.get('content-type') ?? '';
    if (!/html|xml|text/i.test(contentType)) throw new Error(`Unsupported content type ${contentType}`);
    const html = (await response.text()).slice(0, 1_500_000);
    const text = extractArticleText(html, url);
    if (text.length < 180) throw new Error('No readable article body extracted');
    return { url, ok: true, text };
  } catch (error) {
    return {
      url,
      ok: false,
      text: '',
      error: error instanceof Error ? (error.name === 'AbortError' ? 'Timed out' : error.message) : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}
