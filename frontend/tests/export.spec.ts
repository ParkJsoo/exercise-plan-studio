import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key = 'exercise-plan-studio.personal.v1';
const pass = 'synthetic password';
const data = [{ id: 'synthetic', savedAt: '2026-12-31T12:00:00Z', session: { turns: ['<b>synthetic</b>'] }, week: { checkIns: [] } }];

test('기존 암호화 자료는 입력·오류·내보내기 후에도 원본 그대로 남는다', async ({ page }) => {
  await page.goto('/');
  const original = await page.evaluate(async ({ key, pass, data }) => {
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const material = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, hash: 'SHA-256', iterations: 600000 },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(key) },
      aes, enc.encode(JSON.stringify(data)));
    const value = btoa(String.fromCharCode(...salt, ...iv, ...new Uint8Array(cipher)));
    localStorage.setItem(key, value);
    return value;
  }, { key, pass, data });
  await page.reload();
  await expect(page.locator('body')).not.toContainText('synthetic');
  await page.goto('/export.html');
  const password = page.locator('#password');
  const button = page.getByRole('button');
  const sent: string[] = [];
  page.on('request', r => { if (r.url().startsWith('http')) sent.push(r.url()); });
  await password.fill(pass + '?');
  await button.click();
  await expect(page.getByRole('status')).toContainText('비밀번호가 다르거나');
  await expect(password).toHaveValue('');
  await password.fill(pass);
  const download = page.waitForEvent('download');
  await button.click();
  const file = await download;
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(data);
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(original);
  expect(sent).toEqual([]);
  await expect(page.locator('body')).not.toContainText('synthetic');
});

test('저장본이 없거나 접근할 수 없으면 새 저장소를 만들지 않는다', async ({ page }) => {
  await page.goto('/export.html');
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toContainText('기록이 없습니다');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.evaluate(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error(); } }));
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toContainText('접근 권한');
});
