import { briefMinutes } from './impactTotals';
import { sessionMinutes } from './plan/timing';
import { GOAL_LABELS, type Plan } from './plan/types';
import { defaultAdjustment } from './plan/catalog';
import { cues, dose, doseChanges } from './personal/exerciseText';
import { Sheet, W, ink, muted, teal, mint } from './pdfSheet';
import * as fontkit from 'fontkit';
import { Cache, CustomFontEmbedder, PDFDocument, PDFFont, type PDFContext } from 'pdf-lib';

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

export async function renderHandout(plan: Plan, fontData: Uint8Array, signal?: AbortSignal, boldData?: Uint8Array): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const doc = await PDFDocument.create();
  doc.setTitle('내 일주일 운동계획', {showInWindowTitleBar:true}); doc.setProducer('Exercise Plan Studio'); doc.setCreator('Exercise Plan Studio');
  doc.setLanguage('ko-KR');
  const makeFont = (data: Uint8Array) => PDFFont.of(doc.context.nextRef(), doc, new HandoutFont(data, signal));
  const font = makeFont(fontData);
  const bold = boldData ? makeFont(boldData) : font;
  const sheet=new Sheet(doc,font,bold,'개인 초안 · '+plan.startDate,signal);
  const changed=doseChanges(plan).length>0;
  for(const [i,row] of plan.sessions.entries()){
    sheet.start('내 일주일 운동계획   /   '+GOAL_LABELS[plan.goal],i===0?'H1':'Artifact');
    sheet.tags.within('H2',()=>{
      sheet.text((i+1)+'회차   '+row.date,0,sheet.y,18,ink,true);
      sheet.right('예상 '+briefMinutes(sessionMinutes(row)),W,sheet.y+4,12,teal,true);
    });
    sheet.y+=32;
    sheet.paragraph('현재 불편한 증상이나 운동 제한이 있거나 확실하지 않으면 시작을 보류하세요.',10,15,muted);
    if(changed)sheet.paragraph('직접 바꾼 분량 중 기본값보다 많은 세트·반복 또는 짧은 휴식이 있습니다. 실행 전 수치와 단위를 확인하세요.',10,15,ink,true);
    if(row.exercises.some(ex=>ex.adjustment===defaultAdjustment))sheet.paragraph(defaultAdjustment,10,15,muted);
    sheet.y+=8;
    sheet.onContinue=()=>sheet.paragraph((i+1)+'회차   '+row.date+'   (계속)',13,24,teal,true);
    for(const [j,exercise] of row.exercises.entries()){
      const lines=cues(exercise).filter(line=>line!==defaultAdjustment).flatMap(cue=>sheet.wrap(cue,W-24,11));
      const amount=dose(exercise);
      const names=sheet.wrap((j+1)+'. '+exercise.name,W-bold.widthOfTextAtSize(amount,11)-42,12);
      const h=names.length*16+14;
      sheet.ensure(Math.min(650,h+lines.length*16+20));
      sheet.box(0,sheet.y,W,h,mint);
      sheet.tags.within('H3',()=>{
        sheet.lines(names,12,sheet.y+7,12,16,teal,true);
        sheet.right(amount,W-12,sheet.y+8,11,ink,true);
      });
      sheet.y+=h+6;
      for(const line of lines){
        sheet.ensure(16);
        sheet.tags.within('P',()=>sheet.text(line,12,sheet.y,11));
        sheet.y+=16;
      }
      sheet.y+=10;
    }
  }
  sheet.finish();
  signal?.throwIfAborted();
  // PDFFont.of bypasses doc.embedFont's automatic registration on save.
  await Promise.all([font.embed(), bold !== font && bold.embed()]);
  signal?.throwIfAborted();
  const bytes=await doc.save();
  signal?.throwIfAborted();
  return bytes;
}
