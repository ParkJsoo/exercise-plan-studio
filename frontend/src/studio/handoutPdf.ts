/// <reference types="vite/client" />
import regularUrl from './fonts/Pretendard-Regular.ttf?url';
import boldUrl from './fonts/Pretendard-Bold.ttf?url';
import { renderHandout } from './handoutRender';
import { projectPlan, projectVisit, type Handout } from './handoutDocument';
import type { VisitFinal } from './visitModel';
import type { FinalizedPlan } from './model';
import type { BodyMeasurement } from './bodyMeasurement';

async function loadFont(url:string,signal?:AbortSignal) {
  try {
    const response=await fetch(url,{signal});
    if(response.ok) {
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(bytes.length>12 && new DataView(bytes.buffer).getUint32(0)===0x00010000)return bytes;
    }
  } catch {signal?.throwIfAborted();}
  throw new Error('PDF 한글 글꼴을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도하세요.');
}
let fonts: { regular: Uint8Array; bold: Uint8Array } | undefined;
async function prepare(handout: Handout, filename: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  let loaded=fonts;
  if(!loaded) {
    const [regular,bold]=await Promise.all([loadFont(regularUrl,signal),loadFont(boldUrl,signal)]);
    signal?.throwIfAborted();
    loaded={regular,bold};
  }
  const data = await renderHandout(handout, loaded.regular, signal, loaded.bold);
  fonts=loaded;
  signal?.throwIfAborted();
  return {blob:new Blob([new Uint8Array(data).buffer], {type:'application/pdf'}), filename};
}
export function prepareVisitPdf(final: VisitFinal, version: number, signal?: AbortSignal) {
  return prepare(projectVisit(final, version), `상담안내문_${final.draft.date}_${version}판.pdf`, signal);
}
export function preparePlanPdf(snapshot: FinalizedPlan, body: BodyMeasurement | null, version: number, signal?: AbortSignal) {
  return prepare(projectPlan(snapshot, body, version), `기간운동계획서_${snapshot.plan.startDate}_${version}판.pdf`, signal);
}
