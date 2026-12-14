import { derive } from './encryption';
import { loadWorkspace, MAX_WORKSPACE_BYTES, WORKSPACE_STORAGE_KEY as planKey } from './storage';
import { canonicalVisit, readVisit, uuid, visitPrefix } from './visitStorage';

export const vaultKey='exercise-plan-studio.vault.v1';
const prefix='EPSL1.';
const encoder=new TextEncoder();
const random=(size:number)=>crypto.getRandomValues(new Uint8Array(size));
const damaged=()=>new Error('암호화한 저장 자료를 읽을 수 없습니다. 원본은 유지됩니다. 백업 파일을 확인하세요.');
const changed=()=>new Error('다른 창에서 저장 자료가 바뀌었습니다. 덮어쓰지 않았습니다. 현재 작업을 유지하고 저장본을 확인하세요.');
const isPlan=(k:string)=>k===planKey || (k.startsWith(planKey+'.')&&uuid(k.slice(planKey.length+1)));
function keys(storage:Storage) {
  const result:string[]=[];
  for(let i=0;i<storage.length;i++){
    const k=storage.key(i);
    if(k && (isPlan(k) || (k.startsWith(visitPrefix)&&uuid(k.slice(visitPrefix.length)))))result.push(k);
  }
  return result;
}
function base64(bytes:Uint8Array) {
  let text='';
  for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(text);
}
function decode(text:string) {
  return Uint8Array.from(atob(text),c=>c.charCodeAt(0));
}
async function seal(key:CryptoKey,id:string,value:string) {
  const iv=random(12);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(id)},key,encoder.encode(value));
  return prefix+base64(iv)+'.'+base64(new Uint8Array(data));
}
async function open(key:CryptoKey,id:string,raw:string) {
  try {
    if(!raw.startsWith(prefix)||raw.length>MAX_WORKSPACE_BYTES*1.4+128)throw damaged();
    const parts=raw.split('.');
    if(parts.length!==3||parts[1].length!==16)throw damaged();
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(parts[1]),additionalData:encoder.encode(id)},key,decode(parts[2]));
    return new TextDecoder('utf-8',{fatal:true}).decode(data);
  } catch {throw damaged();}
}
export type VaultSession={key:CryptoKey;header:string|null;proof:string;detached?:boolean;pending:Map<string,string>};
export function vaultInfo(storage:Storage) {
  const header=storage.getItem(vaultKey);
  const all=keys(storage);
  const legacy=all.filter(k=>!storage.getItem(k)?.startsWith('EPSL'));
  if(header===null && legacy.length!==all.length)throw damaged();
  return {header,legacy};
}
function put(storage:Storage,id:string,value:string) {
  try {storage.setItem(id,value);}
  catch {throw new Error('저장하지 못했습니다. 브라우저의 저장 공간·권한을 확인하세요. 이전 자료는 유지됩니다.');}
}
async function authenticate(header:string,password:string,extractable=false) {
  try {
    if(header.length>200||header.indexOf(':')!==24)throw damaged();
    const salt=decode(header.slice(0,24));
    if(salt.length!==16)throw damaged();
    const key=await derive(password,salt,extractable);
    const value=await open(key,vaultKey,header.slice(25));
    if(value==='EPSL1')return key;
    if(!value.startsWith('EPSL2:'))throw damaged();
    const bytes=decode(value.slice(6));
    if(bytes.length!==32)throw damaged();
    return await crypto.subtle.importKey('raw',bytes,'AES-GCM',extractable,['encrypt','decrypt']);
  } catch {throw new Error('저장소 비밀번호가 틀리거나 잠금 정보가 손상되었습니다.');}
}

// Replace only the authenticated key envelope. A failed write leaves every
// record and the old password intact, even when the storage quota is tight.
export async function changePassword(storage:Storage,session:VaultSession,password:string,next:string) {
  if(!session.header||vaultInfo(storage).legacy.length)throw new Error('평문 자료를 먼저 이전하세요.');
  if(next.trim().length<12||next===password)throw new Error('현재와 다른 비밀번호를 12자 이상 입력하세요.');
  const old=await authenticate(session.header,password,true);
  const bytes=new Uint8Array(await crypto.subtle.exportKey('raw',old));
  const salt=random(16);
  const header=base64(salt)+':'+await seal(await derive(next,salt),vaultKey,'EPSL2:'+base64(bytes));
  bytes.fill(0);
  const key=await authenticate(header,next);
  if(await open(key,vaultKey,session.proof)!=='session'||storage.getItem(vaultKey)!==session.header)throw changed();
  put(storage,vaultKey,header);
  return {...session,key,header};
}

export async function resume(storage:Storage,password:string,proof:string,readonly:boolean) {
  const header=vaultInfo(storage).header;
  if(readonly) {
    const key=await authenticate(proof,password);
    if(header)return {key,header:null,proof,detached:true,pending:new Map<string,string>()};
  } else if(!header)throw changed();
  const current=await unlock(storage,password,header);
  if(!readonly && await open(current.key,vaultKey,proof)!=='session')throw changed();
  return current;
}

export async function unlock(storage:Storage,password:string,expected:string|null):Promise<VaultSession> {
  const {header,legacy}=vaultInfo(storage);
  if(header!==expected)throw changed();
  const pending=new Map<string,string>();
  let session:VaultSession;
  if(header===null) {
    if(password.trim().length<12)throw new Error('저장소 비밀번호를 12자 이상 입력하세요.');
    const salt=random(16);
    const key=await derive(password,salt);
    const value=base64(salt)+':'+await seal(key,vaultKey,'EPSL1');
    const proof=await seal(key,vaultKey,'session');
    if(storage.getItem(vaultKey)!==null)throw changed();
    try {
      put(storage,vaultKey,value);
      session={key,header:value,proof,pending};
    } catch(e) {
      if(!legacy.length)throw e;
      // No room even for the header. Only allow recovery of validated originals.
      session={key,header:null,proof:value,pending};
    }
  } else {
    const key=await authenticate(header,password);
    session={key,header,proof:await seal(key,vaultKey,'session'),pending};
  }
  // Replace each validated record atomically. A retry skips already encrypted entries.
  for(const id of legacy) {
    const raw=storage.getItem(id);
    if(raw===null||raw.startsWith('EPSL'))throw changed();
    try {
      if(isPlan(id))loadWorkspace(storage,id);
      else readVisit(storage,id.slice(visitPrefix.length));
    } catch {continue;}
    if(session.header===null){pending.set(id,raw);continue;}
    const encrypted=await seal(session.key,id,raw);
    if(await open(session.key,id,encrypted)!==raw)throw damaged();
    if(storage.getItem(vaultKey)!==session.header||storage.getItem(id)!==raw)throw changed();
    try {put(storage,id,encrypted);}
    catch {pending.set(id,raw);}
  }
  return session;
}

export function vaultAccess(storage:Storage,session:VaultSession) {
  function check() {if(storage.getItem(vaultKey)!==session.header)throw changed();}
  async function read(id:string) {
    check();
    const token=storage.getItem(id);
    const raw=token===null||session.pending.get(id)===token?token:await open(session.key,id,token);
    check();
    if(storage.getItem(id)!==token)throw changed();
    return {raw,token};
  }
  async function write(id:string,value:string,previous:string|null) {
    if(session.header===null)throw new Error('저장소를 설정하지 못했습니다. 파일로 백업한 뒤 공간·권한을 확인하고 다시 여세요.');
    const token=await seal(session.key,id,value);
    check();
    // A retry can encrypt the very plaintext record that is open for editing.
    // Accept only that exact original after authenticated decryption.
    if(previous!==null && !previous.startsWith(prefix) && storage.getItem(id)!==previous) {
      const migrated=await read(id);
      if(migrated.raw!==previous)throw changed();
      previous=migrated.token;
    }
    check();
    if(storage.getItem(id)!==previous)throw changed();
    put(storage,id,token);
    session.pending.delete(id);
    return token;
  }
  // Encrypt and recheck every target before the first insertion. Never replace a record.
  function sameRecord(left:string,right:string) {
    if(left===right)return true;
    try {return canonicalVisit(JSON.parse(left))===canonicalVisit(JSON.parse(right));}
    catch {return false;}
  }
  async function insertAll(rows:{key:string;raw:string}[]) {
    if(!session.header)throw new Error('읽기 전용입니다. 공간과 권한을 확인하세요.');
    const additions=new Map<string,string>();
    const originals=new Map<string,string|null>();
    for(const row of rows) {
      const {raw,token}=await read(row.key);
      if(originals.has(row.key) || (raw!==null && !sameRecord(raw,row.raw)))throw changed();
      originals.set(row.key,token);
      if(raw===null)additions.set(row.key,await seal(session.key,row.key,row.raw));
    }
    check();
    for(const [id,token] of originals)if(storage.getItem(id)!==token)throw changed();
    const inserted:string[]=[];
    try {
      for(const [id,token] of additions) {
        put(storage,id,token);
        inserted.push(id);
      }
    } catch(e) {
      for(const id of inserted)if(storage.getItem(id)===additions.get(id))storage.removeItem(id);
      throw e;
    }
    return inserted.length;
  }
  function remove(id:string,previous:string) {
    check();
    if(!session.header || !previous.startsWith(prefix) || !keys(storage).includes(id) ||
      storage.getItem(id)!==previous)throw new Error('저장본이 바뀌었거나 암호화되지 않았습니다. 삭제하지 않았습니다. 목록을 다시 여세요.');
    storage.removeItem(id);
  }
  return {read,write,remove,insertAll,allKeys:()=>keys(storage),planKeys:()=>keys(storage).filter(isPlan)};
}
export type VaultAccess=ReturnType<typeof vaultAccess>;
