import { topics, type Topic } from '../bodyAdvice';

export async function askLocal(text: string, signal: AbortSignal): Promise<Topic> {
  const response = await fetch('/api/v1/consultation/body-topic', {
    method:'POST', body:text, signal, redirect:'error', credentials:'omit', cache:'no-store',
    headers:{'Content-Type':'text/plain','X-Studio-Local':'1'},
  });
  if (!response.ok) throw Error();
  const value = await response.json();
  if (!value || !topics.includes(value.topic) || typeof value.model !== 'string' ||
      Object.keys(value).length !== 2) throw Error();
  return value.topic;
}
