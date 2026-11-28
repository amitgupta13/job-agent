export interface Match {
  requirement: { text: string; mustHave: boolean };
  verdict: 'met' | 'partial' | 'missing';
  reason: string;
  evidence: { chunkId: number; section: string; quote: string } | null;
  rejectedClaim: boolean;
}

export interface Analysis {
  id: string;
  status:
    | 'running'
    | 'awaiting_review'
    | 'saving'
    | 'approved'
    | 'rejected'
    | 'not_job'
    | 'needs_manual'
    | 'failed';
  step: string | null;
  sourceText: string;
  result: { company?: string; role?: string; matches?: Match[]; score?: number; reply?: string };
  error: string | null;
  duplicate: { company: string; role: string; status: string } | null;
}

export const APPLICATION_STATUSES = ['drafted', 'applied', 'interviewing', 'offer', 'closed'] as const;

export interface Application {
  id: string;
  company: string;
  role: string;
  status: (typeof APPLICATION_STATUSES)[number];
  followUpAt: string | null;
  reply: string;
  due: boolean;
}

export interface Chunk {
  id: number;
  section: string;
  text: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly existingId?: string,
  ) {
    super(message);
  }
}

export async function api<T = void>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(`/api${path}`, {
    method,
    headers: body && !isForm ? { 'content-type': 'application/json' } : undefined,
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // The dev proxy answers with plain text when the API is down.
  }
  if (!response.ok) {
    throw new ApiError(data?.message ?? 'The API is not responding. Is it running?', data?.existingId);
  }
  return data as T;
}
