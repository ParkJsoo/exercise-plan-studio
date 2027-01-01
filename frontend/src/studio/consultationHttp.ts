// Only the fixed public catalogue may be fetched from a non-local deployment.
// Callers own note filtering, status messages and endpoint-specific validation.
export function localDevice(host = location.hostname): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

const options = { cache: 'no-store', redirect: 'error', credentials: 'omit' } as const;
const base = '/api/v1/consultation/';
type RequestData =
  | { task: 'body-topic' | 'plan-topics' | 'comparison-topics'|'retry-topics'|'priority-topics' | 'excerpts' | 'locate' | 'wording'; text: string }
  | { task: 'agent' | 'next'; json: object };

export type ConsultationResponse = Pick<Response, 'status' | 'ok'> & {
  json(): Promise<unknown>;
};

export async function postConsultation(data: RequestData, signal: AbortSignal): Promise<ConsultationResponse> {
  if (!localDevice()) throw new Error('로컬 전용');
  signal.throwIfAborted();
  return fetch(base + data.task, {
    ...options, method: 'POST', signal,
    headers: {
      'Content-Type': 'text' in data ? 'text/plain' : 'application/json',
      'X-Studio-Local': '1',
    },
    body: 'text' in data ? data.text : JSON.stringify(data.json),
  });
}

export async function fetchCatalogue(signal: AbortSignal): Promise<unknown> {
  const response = await fetch(base + 'library', { ...options, signal });
  if (!response.ok) throw new Error('자료를 불러오지 못했습니다.');
  return response.json();
}
