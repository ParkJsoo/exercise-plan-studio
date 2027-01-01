// Only the fixed public catalogue may be fetched from a non-local deployment.
// Callers own note filtering, status messages and endpoint-specific validation.
export function localDevice(host = location.hostname): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

const options = { cache: 'no-store', redirect: 'error', credentials: 'omit' } as const;
const base = '/api/v1/consultation/';
type TopicTask = 'plan-topics'|'comparison-topics'|'retry-topics'|'priority-topics';
type RequestData =
  | { task: 'body-topic' | TopicTask | 'excerpts' | 'locate' | 'wording'; text: string }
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

export async function askTopics<T extends string>(task:TopicTask,allowed:readonly T[],question:string,signal:AbortSignal):Promise<T[]> {
  const response=await postConsultation({task,text:question},signal);
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!data || typeof data!=='object' || Object.keys(data).length!==2 || !('topics' in data) ||
    !('model' in data) || typeof data.model!=='string' || !data.model || !Array.isArray(data.topics))throw Error();
  const order=data.topics;
  if(order.length===1 && order[0]==='unknown')return [];
  if(!order.length || order.length>3 || new Set(order).size!==order.length || !order.every(t=>allowed.includes(t)))throw Error();
  return order;
}
