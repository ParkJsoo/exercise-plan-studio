import { archivedEntries } from '../storage';
import { derive } from '../encryption';

const storageKey='exercise-plan-studio.personal.v1';
const encoder=new TextEncoder();
const additionalData=encoder.encode(storageKey);
const changed=()=>new Error('개인 상담 기록이 바뀌었어요. 다시 시도해 주세요.');
const denied=()=>new Error('브라우저의 저장소 접근 권한을 확인해 주세요.');
function current() {
  try {return localStorage.getItem(storageKey);}
  catch {throw denied();}
}

function encode(bytes:Uint8Array) {
  let text='';
  for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(text);
}

// Read the previous encrypted envelope only on explicit export. Its contents
// are never interpreted as UI, executable instructions or a current plan.
export async function readArchive(password: string): Promise<string> {
  const raw = current();
  if (raw === null) throw new Error('이 주소에 저장된 기록이 없습니다. 이전 브라우저와 주소를 확인하세요.');
  if (!globalThis.crypto?.subtle) throw new Error('이 브라우저에서는 암호화된 기록을 열 수 없습니다.');
  if (password.trim().length < 12) throw new Error('이전 비밀번호를 12자 이상 입력하세요.');
  let text: string;
  try {
    if (raw.length > 3_000_000) throw new Error();
    const bytes = Uint8Array.from(atob(raw), char => char.charCodeAt(0));
    if (bytes.length < 44 || encode(bytes) !== raw) throw new Error();
    const key = await derive(password, bytes.slice(0, 16));
    const plain = await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: bytes.slice(16, 28), additionalData,
    }, key, bytes.slice(28));
    text = new TextDecoder('utf-8', { fatal: true }).decode(plain);
    if (!archivedEntries(text)) throw new Error();
  } catch {
    throw new Error('개인 상담 비밀번호가 다르거나 기록이 손상되었어요.');
  }
  if (current() !== raw) throw changed();
  return text;
}
