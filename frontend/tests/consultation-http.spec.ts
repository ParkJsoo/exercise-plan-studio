import { expect, test } from '@playwright/test';
import { localDevice, postConsultation, fetchCatalogue } from '../src/studio/consultationHttp';

test('상담 요청은 로컬 호스트에서만 전송하고 공개 자료 조회에는 원문을 넣지 않는다', async () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]']) expect(localDevice(host)).toBe(true);
  for (const host of ['localhost.example.org', '192.168.0.1', '']) expect(localDevice(host)).toBe(false);
  const original = globalThis.fetch;
  const location = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const calls: { url: string; init?: RequestInit }[] = [];
  const controller = new AbortController();
  const { signal } = controller;
  try {
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return Response.json({});
    };
    const host = { hostname: 'example.org' };
    Object.defineProperty(globalThis, 'location', { configurable: true, value: host });
    const query = { task: 'body-topic', text: '골격근량 의미' } as const;
    await expect(postConsultation(query, signal)).rejects.toThrow('로컬 전용');
    expect(calls).toHaveLength(0);
    await fetchCatalogue(signal);
    expect(calls[0].url).toBe('/api/v1/consultation/library');
    expect(calls[0].init?.body).toBeUndefined();
    host.hostname = 'localhost';
    await postConsultation(query, signal);
    await postConsultation({ task: 'next', json: { version: 1 } }, signal);
    for (const { init } of calls) {
      expect(init?.signal).toBe(signal);
      expect(init).toMatchObject({ credentials: 'omit', cache: 'no-store', redirect: 'error' });
    }
    for (const [call, type, body] of [[calls[1], 'text/plain', query.text], [calls[2], 'application/json', '{"version":1}']] as const) {
      expect(call.init).toMatchObject({ method: 'POST', body, headers: { 'Content-Type': type, 'X-Studio-Local': '1' } });
    }
    controller.abort();
    await expect(postConsultation(query, signal)).rejects.toThrow();
    expect(calls).toHaveLength(3);
  } finally {
    globalThis.fetch = original;
    if (location) Object.defineProperty(globalThis, 'location', location);
    else Reflect.deleteProperty(globalThis, 'location');
  }
});
