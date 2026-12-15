import { Sheet } from './pdfSheet';
import { drawGuide } from './pdfGuide';
import * as fontkit from 'fontkit';
import { drawPlan } from './pdfPlan';
import { Cache, CustomFontEmbedder, PDFDocument, PDFFont, type PDFContext } from 'pdf-lib';
import type { Handout } from './handoutDocument';

// Contextual variants of ~, ×, : and - lack a Unicode mapping in the PDF.
// Keep numeric ranges and dates intact when copied or read aloud.
export const handoutFontOptions = { features: { calt: false, clig: false } };

// Keep the original TrueType file and glyph IDs for Korean PDF readers.
// Limit only the width and Unicode tables to the glyphs actually drawn.
class HandoutFont extends CustomFontEmbedder {
  private readonly used = new Set<number>();

  constructor(data: Uint8Array, private readonly signal?: AbortSignal) {
    super(fontkit.create(data), data, undefined, handoutFontOptions.features);
    const all = this.glyphCache;
    this.glyphCache = Cache.populatedBy(() => all.access().filter(glyph => this.used.has(glyph.id)));
  }

  override encodeText(text: string) {
    const encoded = super.encodeText(text);
    // Identity-H encodes each glyph ID as a two-byte hex string after shaping.
    const hex = encoded.asString();
    for (let i = 0; i < hex.length; i += 4) {
      this.used.add(parseInt(hex.slice(i, i + 4), 16));
    }
    return encoded;
  }

  protected override async embedFontStream(context: PDFContext) {
    this.signal?.throwIfAborted();
    if (typeof CompressionStream === 'undefined') return super.embedFontStream(context);

    let compressed: ArrayBuffer;
    try {
      const source = new Blob([new Uint8Array(this.fontData)]).stream();
      const stream = source.pipeThrough(new CompressionStream('deflate'), {signal: this.signal});
      compressed = await new Response(stream).arrayBuffer();
    } catch {
      this.signal?.throwIfAborted();
      return super.embedFontStream(context);
    }
    this.signal?.throwIfAborted();
    return context.register(context.stream(new Uint8Array(compressed), {Filter: 'FlateDecode'}));
  }
}

export async function renderHandout(handout: Handout, fontData: Uint8Array, signal?: AbortSignal, boldData?: Uint8Array): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const doc = await PDFDocument.create();
  doc.setTitle(handout.title, {showInWindowTitleBar:true}); doc.setProducer('Exercise Plan Studio'); doc.setCreator('Exercise Plan Studio');
  doc.setLanguage('ko-KR');
  const makeFont = (data: Uint8Array) => PDFFont.of(doc.context.nextRef(), doc, new HandoutFont(data, signal));
  const font = makeFont(fontData);
  const bold = boldData ? makeFont(boldData) : font;
  const sheet=new Sheet(doc,font,bold,handout.edition || '',signal);
  if(handout.guide) drawGuide(sheet,handout,handout.guide);
  else if(handout.plan) drawPlan(sheet,handout,handout.plan);
  else throw new Error('안내문 또는 계획서가 필요합니다.');
  sheet.finish();
  signal?.throwIfAborted();
  // PDFFont.of bypasses doc.embedFont's automatic registration on save.
  await Promise.all([font.embed(), bold !== font && bold.embed()]);
  signal?.throwIfAborted();
  const bytes=await doc.save();
  signal?.throwIfAborted();
  return bytes;
}
