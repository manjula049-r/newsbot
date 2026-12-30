import type {
  AgentRun,
  Edition,
  EditionSummary,
  GenerateRequest,
  GenerateResponse,
  NewsroomResponse,
  ScheduleState,
  StoryResponse,
} from '../../shared/types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly edition?: Edition | null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        accept: 'application/json',
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('The newsroom server could not be reached. Check your connection and try again.', 0, 'NETWORK');
  }
  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const errorPayload = (payload ?? {}) as { error?: string; code?: string; edition?: Edition | null };
    throw new ApiError(
      errorPayload.error || `Request failed (${response.status}).`,
      response.status,
      errorPayload.code,
      errorPayload.edition,
    );
  }
  return payload as T;
}

export const api = {
  latestEdition: () => request<{ edition: Edition; previous: EditionSummary | null }>('/api/editions/latest'),
  editionByDate: (date: string) =>
    request<{ edition: Edition; previous: EditionSummary | null; next: EditionSummary | null }>(
      `/api/editions/${encodeURIComponent(date)}`,
    ),
  editions: (limit = 40, offset = 0) =>
    request<{ editions: EditionSummary[]; limit: number; offset: number }>(`/api/editions?limit=${limit}&offset=${offset}`),
  story: (storyId: string) => request<StoryResponse>(`/api/stories/${encodeURIComponent(storyId)}`),
  schedule: () => request<ScheduleState>('/api/schedule'),
  newsroom: () => request<NewsroomResponse>('/api/newsroom'),
  generate: (payload: GenerateRequest, adminToken?: string) =>
    request<GenerateResponse>('/api/admin/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: adminToken ? { 'x-admin-token': adminToken } : undefined,
    }),
  retryEdition: (date: string, adminToken?: string) =>
    request<GenerateResponse>(`/api/admin/editions/${encodeURIComponent(date)}/retry`, {
      method: 'POST',
      body: '{}',
      headers: adminToken ? { 'x-admin-token': adminToken } : undefined,
    }),
};

export type { AgentRun };
