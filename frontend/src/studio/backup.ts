import { addDays, validDate } from './dates';
import { decodeWorkspace, MAX_WORKSPACE_BYTES, storageSchema, WORKSPACE_STORAGE_KEY, type SavedWorkspace } from './storage';
import { canonicalVisit, decodeVisit, uuid, visitPrefix, type VisitRecord } from './visitStorage';
import type { Plan } from './model';

export type BackupSource = { kind: 'plan'; key: string; data: SavedWorkspace } |
  { kind: 'visit'; key: string; data: VisitRecord };
const encoder = new TextEncoder();
const header = encoder.encode('EPSB1');
const limit = MAX_WORKSPACE_BYTES + 512;
const invalid = () => new Error('백업 형식이나 확정 이력이 올바르지 않습니다.');
const iso = (s:string) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;

function checkIds(items: {id:string}[]) {
  if (items.some(i=>!i.id.trim()) || new Set(items.map(i=>i.id)).size !== items.length) throw invalid();
}
function checkPlan(plan:Plan,final=false) {
  if (!Number.isInteger(plan.weeks) || plan.weeks < 1 || plan.weeks > 8) throw invalid();
  if (!validDate(plan.startDate)) throw invalid();
  const end=addDays(plan.startDate,plan.weeks*7-1);
  if (!validDate(end) || (final && (!plan.sessions.length || plan.sessions.some(s=>
    !validDate(s.date) || s.date<plan.startDate || s.date>end || !s.exercises.length)))) throw invalid();
  checkIds(plan.sessions);
  for (const session of plan.sessions) checkIds(session.exercises);
}

// The file cannot select arbitrary storage keys. Validate history without re-approving it.
function validate(source: BackupSource) {
  const {key,kind}=source;
  if (typeof key !== 'string' || source.data?.version !== 1) throw invalid();
  if (kind === 'plan') {
    const prefix = WORKSPACE_STORAGE_KEY+'.';
    if (key !== WORKSPACE_STORAGE_KEY && !(key.startsWith(prefix) && uuid(key.slice(prefix.length)))) throw invalid();
    const data=decodeWorkspace(source.data);
    if (data.plan) checkPlan(data.plan);
    for (const {snapshot:f} of data.finals) {
      checkPlan(f.plan,true);
      const {member,plan,bodyRevision,review}=f;
      if (!f.confirmedBy.trim() || !iso(f.confirmedAt) || !iso(review.reviewedAt) ||
          review.findings.some(x=>x.blocking) ||
          canonicalVisit(JSON.parse(review.key)) !== canonicalVisit({policy:review.policyVersion,member,plan,bodyRevision})) throw invalid();
    }
    return {kind,key,data};
  }
  if (kind !== 'visit' || !key.startsWith(visitPrefix)) throw invalid();
  const data=decodeVisit(source.data,key.slice(visitPrefix.length));
  checkIds(data.draft.actions);
  let previous=-1;
  for (const {final} of data.entries) {
    if (final.revision<=previous || final.revision>data.draft.revision ||
        (final.revision===data.draft.revision && canonicalVisit(final.draft)!==canonicalVisit(data.draft))) throw invalid();
    previous=final.revision;
    if (!validDate(final.draft.date)) throw invalid();
    checkIds(final.draft.actions);
  }
  return {kind,key,data};
}

async function derive(password:string,salt:Uint8Array<ArrayBuffer>) {
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function createBackup(source:BackupSource,password:string) {
  if (password.trim().length < 12) throw new Error('비밀번호를 12자 이상 입력하세요.');
  const checked=validate(source);
  storageSchema.enforceSize(JSON.stringify(checked.data));
  const plain=encoder.encode(JSON.stringify({...checked,created:new Date().toISOString()}));
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header},await derive(password,salt),plain);
  return new Blob([header,salt,iv,encrypted],{type:'application/octet-stream'});
}
export async function inspectBackup(file:Blob,password:string) {
  if (file.size>limit || file.size<49) throw new Error('백업 파일 크기를 확인하세요. 작업 한도는 2 MB입니다.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (!header.slice(0,4).every((v,i)=>v===bytes[i])) throw invalid();
  if (bytes[4]!==header[4]) throw new Error('지원하지 않는 백업 버전입니다. 내보낸 앱 버전을 확인하세요.');
  const key=await derive(password,bytes.slice(5,21));
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(21,33),additionalData:header},key,bytes.slice(33))
    .catch(()=>{throw new Error('비밀번호가 틀리거나 파일이 손상되었습니다.');});
  try {
    const input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
    if (!iso(input.created) || Object.keys(input).length!==4) throw invalid();
    const checked=validate(input);
    const raw=JSON.stringify(checked.data);
    storageSchema.enforceSize(raw);
    return {key:checked.key,kind:checked.kind,raw,created:new Date(input.created),
      count:'finals' in checked.data ? checked.data.finals.length : checked.data.entries.length};
  } catch { throw invalid(); }
}
export type Preview=Awaited<ReturnType<typeof inspectBackup>>;
export function checkTarget(storage:Pick<Storage,"getItem">,preview:Preview,current:string) {
  const existing=storage.getItem(preview.key);
  if (existing===preview.raw) throw new Error('같은 백업이 이미 저장되어 있습니다. 중복 저장하지 않았습니다.');
  if (existing!==null || current===preview.key) throw new Error('같은 번호의 작업이 있습니다. 덮어쓰지 않았습니다. 다른 브라우저 프로필에서 복원하세요.');
}
export async function restoreBackup(preview:Preview,current:string) {
  await navigator.locks.request('studio-backup',()=>{
    checkTarget(localStorage,preview,current);
    localStorage.setItem(preview.key,preview.raw);
  });
}
