import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream } from 'pdf-lib';
import * as fontkit from 'fontkit';
import { renderHandout } from '../src/studio/handoutRender';
import type { Handout } from '../src/studio/handoutDocument';

const font = (weight: string) => readFile(new URL('../src/studio/fonts/Pretendard-' + weight + '.ttf', import.meta.url));
const handout: Handout = {
  title: '상담 안내문', meta: '', sections: [],
  guide: {date: '2026-12-15', actions: [], summary: '일정 확인', question: '', held: [],
    next: '확인할 날짜와 실행량 '.repeat(200) + '끝 4~6회 × 2세트'},
};
const name = PDFName.of;
const hex = (id: number) => id.toString(16).padStart(4, '0').toUpperCase();
const inflate = (dict: PDFDict, key: string) => inflateSync(dict.lookup(name(key), PDFStream).getContents());

async function checkFonts(bytes: Uint8Array, originals: Buffer[]) {
  const doc = await PDFDocument.load(bytes);
  expect(doc.getPageCount()).toBeGreaterThan(1);
  const fonts = doc.context.enumerateIndirectObjects().map(([,obj]) => obj)
    .filter((obj): obj is PDFDict => obj instanceof PDFDict && obj.get(name('Subtype')) === name('Type0'));
  expect(fonts).toHaveLength(originals.length);
  for (const [index, dict] of fonts.entries()) {
    const cid = dict.lookup(name('DescendantFonts'), PDFArray).lookup(0, PDFDict);
    const ttf = inflate(cid.lookup(name('FontDescriptor'), PDFDict), 'FontFile2');
    expect(ttf.equals(originals[index])).toBe(true);
    const face = fontkit.create(ttf);
    const cmap = inflate(dict, 'ToUnicode').toString();
    const widths = cid.lookup(name('W'), PDFArray);
    const byId = new Map<number,number>();
    for (let i = 0; i < widths.size(); i += 2) {
      const start = widths.lookup(i, PDFNumber).asNumber();
      const run = widths.lookup(i + 1, PDFArray);
      for (let j = 0; j < run.size(); j++) byId.set(start + j, run.lookup(j, PDFNumber).asNumber());
    }
    for (const c of index === 0 ? '끝4~6회×2세트' : '상담안내문') {
      const code = c.codePointAt(0)!;
      const glyph = face.glyphForCodePoint(code);
      expect(cmap).toContain('<' + hex(glyph.id) + '> <' + hex(code) + '>');
      expect(byId.get(glyph.id)).toBeCloseTo(glyph.advanceWidth * 1000 / face.unitsPerEm);
    }
    const unused = face.glyphForCodePoint('힣'.codePointAt(0)!).id;
    expect(cmap).not.toContain('<' + hex(unused) + '> <D7A3>');
    expect(byId.has(unused)).toBe(false);
  }
}

test('두 원본 글꼴을 유지하고 마지막 쪽까지 사용한 문자에만 너비와 유니코드를 기록한다', async () => {
  const regular = await font('Regular'), bold = await font('Bold');
  await checkFonts(await renderHandout(handout, regular, undefined, bold), [regular, bold]);
});

test('기본 압축을 사용할 수 없거나 실패하면 대체 압축하고 생성 취소는 그대로 전달한다', async () => {
  const regular = await font('Regular');
  const native = Object.getOwnPropertyDescriptor(globalThis, 'CompressionStream')!;
  const controller = new AbortController();
  let calls = 0;
  try {
    Object.defineProperty(globalThis, 'CompressionStream', {configurable:true, value:undefined});
    await checkFonts(await renderHandout(handout, regular), [regular]);
    Object.defineProperty(globalThis, 'CompressionStream', {configurable:true, value:class {
      constructor() {
        if (++calls === 2) controller.abort();
        throw new Error('압축 실패');
      }
    }});
    await checkFonts(await renderHandout(handout, regular), [regular]);
    await expect(renderHandout(handout, regular, controller.signal)).rejects.toMatchObject({name:'AbortError'});
    expect(calls).toBe(2);
  } finally {
    Object.defineProperty(globalThis, 'CompressionStream', native);
  }
});
