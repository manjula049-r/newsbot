import sharp from 'sharp';
import type { ImageSettings } from '../config.ts';

/** Trim letterbox bands and the provider's corner mark, then re-encode for the web. */
async function cleanPollinationsImage(bytes: Buffer, fallbackMime: string): Promise<{ bytes: Buffer; mimeType: string; extension: string }> {
  try {
    const meta = await sharp(bytes).metadata();
    if (meta.width && meta.height && meta.height > 620 && meta.width > 900) {
      const cleaned = await sharp(bytes)
        .extract({ left: 12, top: 18, width: meta.width - 24, height: meta.height - 64 })
        .jpeg({ quality: 84, mozjpeg: true, progressive: true })
        .toBuffer();
      return { bytes: cleaned, mimeType: 'image/jpeg', extension: 'jpg' };
    }
  } catch {
    // If the optimizer cannot read the response, pass the provider image through untouched.
  }
  const extension = fallbackMime.includes('jpeg') || fallbackMime.includes('jpg') ? 'jpg' : extensionForMime(fallbackMime);
  return { bytes, mimeType: fallbackMime, extension };
}

export interface GeneratedImage {
  bytes: Buffer;
  mimeType: string;
  extension: string;
  provider: string;
  model: string;
  revisedPrompt?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extensionForMime(mime: string): string {
  const normalized = mime.toLowerCase();
  if (normalized.includes('jpeg') || normalized.includes('jpg')) return 'jpg';
  if (normalized.includes('webp')) return 'webp';
  if (normalized.includes('svg')) return 'svg';
  return 'png';
}

async function postJson(url: string, init: RequestInit, timeoutMs = 180_000): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      const text = await response.text();
      if (response.ok) return JSON.parse(text) as unknown;
      lastError = new Error(`Image request failed (HTTP ${response.status}): ${text.slice(0, 400)}`);
      if (response.status !== 429 && response.status < 500) throw lastError;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (/^Image request failed \(HTTP 4/.test(message) && !/HTTP 429/.test(message)) throw error;
    } finally {
      clearTimeout(timer);
    }
    await sleep(1200 * attempt * attempt);
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Generate one editorial illustration using the configured image API.
 * The caller is responsible for storing the bytes and adding the visible
 * "AI-generated illustration" label; this module only talks to the provider.
 */
export async function generateEditorialImage(settings: ImageSettings, prompt: string): Promise<GeneratedImage> {
  if (!settings.configured) throw new Error('No image generation provider is configured');
  if (settings.provider === 'openai') return generateWithOpenAi(settings, prompt);
  if (settings.provider === 'gemini') return generateWithGemini(settings, prompt);
  if (settings.provider === 'pollinations') return generateWithPollinations(settings, prompt);
  throw new Error(`Unsupported image provider: ${settings.provider}`);
}

/**
 * Free, keyless Flux endpoint. It allows roughly one image per 45 seconds per
 * network, so rate-limit responses are honoured with a polite wait before
 * retrying. Used for the starter edition artwork and as an optional provider.
 */
async function generateWithPollinations(settings: ImageSettings, prompt: string): Promise<GeneratedImage> {
  const base = settings.baseUrl || 'https://image.pollinations.ai/prompt';
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const url = new URL(`${base.replace(/\/+$/, '')}/${encodeURIComponent(prompt)}`);
    url.searchParams.set('width', '1280');
    url.searchParams.set('height', '854');
    url.searchParams.set('model', settings.model || 'flux');
    url.searchParams.set('nologo', 'true');
    url.searchParams.set('seed', String(10_000 + Math.floor(Math.random() * 89_000)));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 150_000);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { 'user-agent': 'Mozilla/5.0 DailyChronicleNewsbot/1.0' },
      });
      const contentType = response.headers.get('content-type') ?? '';
      if (response.ok && contentType.startsWith('image/')) {
        const rawBytes = Buffer.from(await response.arrayBuffer());
        const cleaned = await cleanPollinationsImage(rawBytes, contentType.split(';')[0]);
        return {
          bytes: cleaned.bytes,
          mimeType: cleaned.mimeType,
          extension: cleaned.extension,
          provider: 'pollinations',
          model: settings.model || 'flux',
        };
      }
      const body = await response.text();
      if (attempt === 6) throw new Error(`Pollinations image request failed (HTTP ${response.status}): ${body.slice(0, 180)}`);
      let waitMs = 48_000;
      try {
        const parsed = JSON.parse(body) as { error?: { timestamp?: string } };
        const timestamp = parsed.error?.timestamp ? Date.parse(parsed.error.timestamp) : NaN;
        if (Number.isFinite(timestamp)) waitMs = Math.max(20_000, Math.min(75_000, timestamp + 3_000 - Date.now()));
      } catch {
        // non-JSON response: use the default wait
      }
      await sleep(waitMs);
    } catch (error) {
      if (attempt === 6) throw error instanceof Error ? error : new Error(String(error));
      await sleep(12_000 * attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Pollinations image request exhausted its retries');
}

async function generateWithOpenAi(settings: ImageSettings, prompt: string): Promise<GeneratedImage> {
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${settings.apiKey}`,
  };
  const baseBody: Record<string, unknown> = {
    model: settings.model,
    prompt,
    n: 1,
    size: '1536x1024',
    quality: 'medium',
  };
  let data: {
    data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
    error?: { message?: string };
  };
  try {
    data = (await postJson(`${settings.baseUrl}/images/generations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...baseBody, response_format: 'b64_json' }),
    })) as typeof data;
  } catch (error) {
    // gpt-image-1 defaults to b64_json and rejects the explicit response_format on some gateways.
    if (error instanceof Error && /HTTP 400|response_format|unknown parameter/i.test(error.message)) {
      data = (await postJson(`${settings.baseUrl}/images/generations`, {
        method: 'POST',
        headers,
        body: JSON.stringify(baseBody),
      })) as typeof data;
    } else {
      throw error;
    }
  }
  const item = data.data?.[0];
  if (!item?.b64_json) {
    throw new Error(`OpenAI image response did not include image data${data.error?.message ? `: ${data.error.message}` : ''}`);
  }
  const bytes = Buffer.from(item.b64_json, 'base64');
  return {
    bytes,
    mimeType: 'image/png',
    extension: 'png',
    provider: 'openai',
    model: settings.model,
    revisedPrompt: item.revised_prompt,
  };
}

async function generateWithGemini(settings: ImageSettings, prompt: string): Promise<GeneratedImage> {
  const url = `${settings.baseUrl}/models/${encodeURIComponent(settings.model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;
  const data = (await postJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
    }),
  })) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          inlineData?: { mimeType?: string; data?: string };
          inline_data?: { mime_type?: string; data?: string };
        }>;
      };
    }>;
    error?: { message?: string };
  };
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    const rawData = inline?.data;
    if (rawData) {
      const mimeType = ('mimeType' in inline! ? inline!.mimeType : (inline as { mime_type?: string }).mime_type) ?? 'image/png';
      return {
        bytes: Buffer.from(rawData, 'base64'),
        mimeType,
        extension: extensionForMime(mimeType),
        provider: 'gemini',
        model: settings.model,
      };
    }
  }
  throw new Error(`Gemini image response did not include image data${data.error?.message ? `: ${data.error.message}` : ''}`);
}
