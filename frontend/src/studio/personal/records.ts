import type { CheckIn } from './weekReview';
import type { Session } from '../bodyChat/session';
import { derive } from '../encryption';

import type { Plan } from '../plan/types';

export type PersonalWeek={age:number;checkedOn:string;plan:Plan;checkIns?:CheckIn[]};
export type RecordEntry={id:string;savedAt:string;session:Session;week?:PersonalWeek};
export const storageKey='exercise-plan-studio.personal.v1';
const encoder=new TextEncoder();
const additionalData=encoder.encode(storageKey);
const changed=()=>new Error('개인 상담 기록이 바뀌었어요. 기록을 다시 열어 확인해 주세요.');
const denied=()=>new Error('브라우저의 저장 권한과 남은 공간을 확인해 주세요.');
function current() {
  try {return localStorage.getItem(storageKey);}
  catch {throw denied();}
}

export function hasRecords():boolean {
  try {return current()!==null;}
  catch {return false;}
}

function encode(bytes:Uint8Array) {
  let text='';
  for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(text);
}

async function open(password:string) {
  if(!globalThis.crypto?.subtle)throw new Error('이 브라우저에서는 상담 기록 암호화를 사용할 수 없어요.');
  if(password.trim().length<12)throw new Error('개인 상담 비밀번호를 12자 이상 입력하세요.');
  const raw=current();
  // Keep the plan validation modules off the initial page.
  const {validate}=await import('./recordsSchema').catch(()=>{
    throw new Error('기록 기능을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
  });
  if(raw===null){
    const salt=crypto.getRandomValues(new Uint8Array(16));
    return {raw,validate,salt,key:await derive(password,salt),entries:[] as RecordEntry[]};
  }
  try {
    if(raw.length>3_000_000)throw denied();
    const bytes=Uint8Array.from(atob(raw),char=>char.charCodeAt(0));
    if(bytes.length<44 || encode(bytes)!==raw)throw denied();
    const salt=bytes.slice(0,16);
    const key=await derive(password,salt);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),additionalData},key,bytes.slice(28));
    const entries=validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain)));
    return {raw,validate,salt,key,entries};
  } catch {
    throw new Error('개인 상담 비밀번호가 다르거나 기록이 손상되었어요.');
  }
}

export async function readRecords(password:string):Promise<RecordEntry[]> {
  const {raw,entries}=await open(password);
  if(current()!==raw)throw changed();
  return entries;
}

async function update(password:string,edit:(entries:RecordEntry[])=>RecordEntry[]) {
  const {raw,validate,salt,key,entries}=await open(password);
  const next=edit(entries);
  if(next.length>100)throw new Error('개인 상담 기록은 100개까지 보관할 수 있어요. 이전 기록을 확인해 주세요.');
  let value:string|null=null;
  if(next.length){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const plain=encoder.encode(JSON.stringify(validate(next)));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,plain);
    const bytes=new Uint8Array(28+cipher.byteLength);
    bytes.set(salt); bytes.set(iv,16); bytes.set(new Uint8Array(cipher),28);
    value=encode(bytes);
  }
  // Serialize the compare-and-write across tabs, including the first save.
  if(!navigator.locks)throw new Error('이 브라우저에서는 여러 창의 동시 수정을 방지할 수 없어 기록을 변경하지 않았어요.');
  // Reject through the callback promise so a failed write also releases the lock in Node.
  await navigator.locks.request(storageKey,async()=>{
    if(current()!==raw)throw changed();
    try {
      if(value===null)localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey,value);
    } catch {throw denied();}
  }).catch(error=>{throw error instanceof DOMException ? denied() : error;});
}

export async function saveRecord(password:string,session:Session,week?:PersonalWeek):Promise<void> {
  // Explicit allowlist. Neither pending proposals nor editor/AI state resume as facts.
  const {body,turns,answers,skipped,concerns,phase,done}=session;
  const snapshot={body,turns,answers,skipped,concerns,phase,done};
  await update(password,entries=>[
    {id:crypto.randomUUID(),savedAt:new Date().toISOString(),session:snapshot,...(week?{week}:{})},...entries,
  ]);
}

export async function removeRecord(password:string,id:string):Promise<void> {
  await update(password,entries=>{
    if(!entries.some(entry=>entry.id===id))throw changed();
    return entries.filter(entry=>entry.id!==id);
  });
}
