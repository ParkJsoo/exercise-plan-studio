import {test,expect} from '@playwright/test';
import {initial,measurement,prepare,reply,type Session} from '../src/studio/bodyChat/session';
import {hasRecords,readRecords,saveRecord,removeRecord} from '../src/studio/personal/records';

const password='synthetic personal test';
const expertKey='exercise-plan-studio.vault.v1';
const store=new Map<string,string>();
const storage={
  getItem:(key:string)=>store.get(key)??null,
  setItem:(key:string,value:string)=>{store.set(key,value);},
  removeItem:(key:string)=>{store.delete(key);},
};
const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
// Node 22 has Web Crypto but no Web Locks. Model exclusive access in this test process.
const mockLocks=!navigator.locks;
let queue=Promise.resolve();
test.beforeEach(()=>{
  if(mockLocks)Object.defineProperty(navigator,'locks',{configurable:true,value:{
    request:(_name:string,write:()=>Promise<void>)=>{
      const result=queue.then(write);
      queue=result.catch(()=>{});
      return result;
    },
  }});
  store.clear();
  store.set(expertKey,'expert vault');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{...storage}});
});
test.afterEach(()=>{
  if(mockLocks)Reflect.deleteProperty(navigator,'locks');
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else Reflect.deleteProperty(globalThis,'localStorage');
});
const measured=measurement(initial,{
  confirmedBy:'본인',confirmedAt:'2026-12-14T00:00:00.000Z',measuredOn:'2026-12-13',
  source:'manual',device:'',conditions:'',
  values:[{metric:'weight',value:62.5,unit:'kg',page:null,region:'직접 입력'}],
});
const ask=(session:Session,text:string)=>reply(session,prepare(session,text));
const personal=()=>[...store.keys()].find(key=>key!==expertKey)!;

test('개인 기록은 전문가 보관함과 분리하고 미확인 제안과 초안을 제외한다',async()=>{
  expect(hasRecords()).toBe(false);
  const partial:Session={...ask(measured,'체중이 뭔가요?'),phase:'exercise',
    answers:{minutes:'20분'},pending:{minutes:'30분'},pendingConcerns:['support'],editing:'minutes'};
  await saveRecord(password,partial);
  expect(hasRecords()).toBe(true);
  expect(store.size).toBe(2);
  const raw=store.get(personal())!;
  expect(raw).not.toMatch(/62\.5|체중|2026-12|20분|synthetic/);
  const [entry]=await readRecords(password);
  expect(entry.session.body).toEqual(measured.body);
  expect(entry.session.answers).toEqual({minutes:'20분'});
  expect(entry.session.pending).toBeUndefined();
  expect(entry.session.pendingConcerns).toBeUndefined();
  expect(entry.session.editing).toBeUndefined();
  const held=ask(ask(partial,'체중을 잘못 입력했어요'),'의료진이 운동을 제한했어요');
  await saveRecord(password,held);
  const [latest,older]=await readRecords(password);
  expect(older).toEqual(entry);
  expect(latest.session.phase).toBe('held');
  expect(latest.session.body).toBeNull();
  expect(JSON.stringify(latest)).not.toContain('62.5');
  await removeRecord(password,older.id);
  expect(await readRecords(password)).toEqual([latest]);
  await removeRecord(password,latest.id);
  expect(hasRecords()).toBe(false);
  expect([...store]).toEqual([[expertKey,'expert vault']]);
});

test('비밀번호 오류, 잘못된 단위, 손상과 저장 공간 부족은 기록을 바꾸지 않는다',async()=>{
  await expect(saveRecord('short',measured)).rejects.toThrow('12자');
  expect(hasRecords()).toBe(false);
  await saveRecord(password,measured);
  const key=personal(), raw=store.get(key)!;
  await expect(saveRecord(password+'?',measured)).rejects.toThrow('비밀번호');
  await expect(saveRecord(password,{...measured,body:{...measured.body!,
    values:[{...measured.body!.values[0],unit:'%'}]}})).rejects.toThrow();
  await expect(removeRecord(password,'없는 번호')).rejects.toThrow('바뀌었어요');
  localStorage.setItem=()=>{throw new Error('용량 부족');};
  await expect(saveRecord(password,measured)).rejects.toThrow('공간');
  expect(store.get(key)).toBe(raw);
  store.set(key,raw.slice(1));
  await expect(saveRecord(password,measured)).rejects.toThrow('손상');
  expect(store.get(key)).toBe(raw.slice(1));
});

test('동시에 시작된 저장과 읽기 도중 발생한 다른 창의 변경을 덮어쓰지 않는다',async()=>{
  const results=await Promise.allSettled([saveRecord(password,measured),saveRecord(password,measured)]);
  expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
  expect(await readRecords(password)).toHaveLength(1);
  const stale=readRecords(password);
  store.set(personal(),'새 저장본');
  await expect(stale).rejects.toThrow('바뀌었어요');
  expect(store.get(personal())).toBe('새 저장본');
});
