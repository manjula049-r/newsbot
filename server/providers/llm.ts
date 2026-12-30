import type { LlmSettings } from '../config.ts';

export interface LlmCompletionRequest {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url: string, init: RequestInit, attempts = 3, timeoutMs = 120_000): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      if (response.ok) return response;
      const body = await response.text();
      const retryable = response.status === 429 || response.status >= 500;
      lastError = new Error(`LLM request failed (HTTP ${response.status}): ${body.slice(0, 500)}`);
      if (!retryable || attempt === attempts) throw lastError;
    } catch (error) {
      lastError = error;
      if (attempt === attempts) throw error;
      // Abort/timeout and network errors are retried; non-retryable HTTP errors already threw above.
      const message = error instanceof Error ? error.message : String(error);
      if (/^LLM request failed \(HTTP 4/.test(message) && !/HTTP 429/.test(message)) throw error;
    } finally {
      clearTimeout(timer);
    }
    await sleep(900 * attempt * attempt);
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** Remove markdown fences and isolate the outermost JSON object/array. */
export function extractJson<T = unknown>(raw: string): T {
  let text = raw.trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fence?.[1]) text = fence[1].trim();
  try {
    return JSON.parse(text) as T;
  } catch {
    // Fall through to bracket isolation.
  }
  const objectStart = text.indexOf('{');
  const arrayStart = text.indexOf('[');
  const starts = [objectStart, arrayStart].filter((n) => n >= 0);
  if (starts.length === 0) throw new Error(`Model response did not contain JSON: ${text.slice(0, 300)}`);
  const start = Math.min(...starts);
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        const slice = text.slice(start, i + 1);
        return JSON.parse(slice) as T;
      }
    }
  }
  throw new Error(`Model response contained incomplete JSON: ${text.slice(0, 300)}`);
}

/**
 * Provider-agnostic LLM client. Supports any OpenAI-compatible endpoint
 * (OpenAI, OpenRouter, DeepSeek, Groq, Ollama), Anthropic Messages, and Gemini.
 */
export class LlmClient {
  constructor(private readonly settings: LlmSettings) {}

  get available(): boolean {
    return this.settings.configured;
  }

  get label(): string {
    return `${this.settings.provider}:${this.settings.model}`;
  }

  async complete(request: LlmCompletionRequest): Promise<string> {
    if (!this.settings.configured) throw new Error('No LLM provider is configured');
    const provider = this.settings.provider;
    if (provider === 'anthropic') return this.completeAnthropic(request);
    if (provider === 'gemini') return this.completeGemini(request);
    return this.completeOpenAiCompatible(request);
  }

  async completeJson<T>(request: LlmCompletionRequest): Promise<T> {
    const raw = await this.complete({ ...request, json: true });
    return extractJson<T>(raw);
  }

  private async completeOpenAiCompatible(request: LlmCompletionRequest): Promise<string> {
    const messages: ChatMessage[] = [
      { role: 'system', content: request.system },
      { role: 'user', content: request.user },
    ];
    const buildBody = (withJsonMode: boolean): Record<string, unknown> => ({
      model: this.settings.model,
      messages,
      temperature: request.temperature ?? 0.3,
      max_tokens: request.maxTokens ?? 3500,
      ...(withJsonMode ? { response_format: { type: 'json_object' } } : {}),
    });
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      authorization: `Bearer ${this.settings.apiKey || 'ollama'}`,
    };
    if (this.settings.provider === 'openrouter') {
      headers['http-referer'] = 'https://thedailychronicle.local';
      headers['x-title'] = 'The Daily Chronicle';
    }
    const url = `${this.settings.baseUrl}/chat/completions`;
    let response: Response;
    try {
      response = await fetchWithRetry(
        url,
        { method: 'POST', headers, body: JSON.stringify(buildBody(Boolean(request.json))) },
        3,
        150_000,
      );
    } catch (error) {
      // Some OpenAI-compatible gateways reject response_format; retry once without it.
      if (request.json && error instanceof Error && /HTTP 400|response_format|json_object/i.test(error.message)) {
        response = await fetchWithRetry(url, { method: 'POST', headers, body: JSON.stringify(buildBody(false)) }, 2, 150_000);
      } else {
        throw error;
      }
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map((part) => part.text ?? '').join('');
    throw new Error('LLM returned an empty response');
  }

  private async completeAnthropic(request: LlmCompletionRequest): Promise<string> {
    const response = await fetchWithRetry(
      `${this.settings.baseUrl}/v1/messages`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': this.settings.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.settings.model,
          max_tokens: request.maxTokens ?? 3500,
          temperature: request.temperature ?? 0.3,
          system: request.system,
          messages: [{ role: 'user', content: request.user }],
        }),
      },
      3,
      150_000,
    );
    const data = (await response.json()) as { content?: Array<{ type?: string; text?: string }> };
    const text = (data.content ?? [])
      .filter((part) => part.type === 'text' || typeof part.text === 'string')
      .map((part) => part.text ?? '')
      .join('\n');
    if (!text) throw new Error('Anthropic returned an empty response');
    return text;
  }

  private async completeGemini(request: LlmCompletionRequest): Promise<string> {
    const url = `${this.settings.baseUrl}/models/${encodeURIComponent(this.settings.model)}:generateContent?key=${encodeURIComponent(this.settings.apiKey)}`;
    const response = await fetchWithRetry(
      url,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: request.system }] },
          contents: [{ role: 'user', parts: [{ text: request.user }] }],
          generationConfig: {
            temperature: request.temperature ?? 0.3,
            maxOutputTokens: request.maxTokens ?? 3500,
            ...(request.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      },
      3,
      150_000,
    );
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('');
    if (!text) throw new Error('Gemini returned an empty response');
    return text;
  }
}
