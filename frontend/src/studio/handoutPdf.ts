/// <reference types="vite/client" />
import regularUrl from './fonts/Pretendard-Regular.ttf?url';
import boldUrl from './fonts/Pretendard-Bold.ttf?url';
import { renderHandout } from './handoutRender';
import type { Plan } from './plan/types';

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
export async function preparePlanPdf(plan: Plan, signal: AbortSignal) {
  signal?.throwIfAborted();
  let loaded=fonts;
  if(!loaded) {
    const [regular,bold]=await Promise.all([loadFont(regularUrl,signal),loadFont(boldUrl,signal)]);
    signal?.throwIfAborted();
    loaded={regular,bold};
  }
  const data = await renderHandout(plan, loaded.regular, signal, loaded.bold);
  fonts=loaded;
  signal?.throwIfAborted();
  return new Blob([new Uint8Array(data).buffer], {type:'application/pdf'});
}
