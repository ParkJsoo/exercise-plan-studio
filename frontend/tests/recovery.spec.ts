import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {storageAction,vaultPassword} from './vaultTask';
import {vaultAccess,unlock} from '../src/studio/vault';
import {newVisit} from '../src/studio/visitModel';
import {visitPrefix} from '../src/studio/visitStorage';
import {exportAll,inspectFile} from '../src/studio/backup';
import {actions} from './browserTask';

test('일괄 복원 중 용량 부족과 충돌은 기존 저장본을 보존하고 같은 파일을 재시도할 수 있다',async()=>{
  const map=new Map<string,string>();
  let full=true;
  const store={get length(){return map.size;},key:(i:number)=>[...map.keys()][i],
    getItem:(id:string)=>map.get(id)??null,removeItem:(id:string)=>map.delete(id),
    setItem:(id:string,value:string)=>{if(full&&id==='b')throw Error();map.set(id,value);}} as unknown as Storage;
  const draft=newVisit('2026-12-14');
  const legacy=visitPrefix+draft.id;
  map.set(legacy,JSON.stringify({entries:[],draft,version:1,handoffAt:null}));
  const db=vaultAccess(store,await unlock(store,vaultPassword,null));
  const batch=await inspectFile(await exportAll(db,vaultPassword),vaultPassword);
  expect(await db.insertAll(batch.rows)).toBe(0);
  map.delete(legacy);
  const rows=[{key:'a',raw:'A'},{key:'b',raw:'B'}];
  await expect(db.insertAll(rows)).rejects.toThrow('공간');
  expect(map.size).toBe(1);
  full=false;
  await db.write('b','C',null);
  await expect(db.insertAll(rows)).rejects.toThrow('덮어쓰지');
  expect(map.has('a')).toBe(false);
  expect((await db.read('b')).raw).toBe('C');
  map.delete('b');
  expect(await db.insertAll(rows)).toBe(2);
  expect(await db.insertAll(rows)).toBe(0);
});

for(const width of [390,820,1320])test.describe(width+'px',()=>{
  test.use({viewport:{width,height:900},hasTouch:width<1000,
    isMobile:async({browserName},use)=>use(width<1000&&browserName!=='firefox')});
  test('암호화 자동 저장 후 탭을 닫고 계획과 상담을 한 파일로 이전',async({page,context,browser},info)=>{
    const {hit,fill}=actions(page);
    await page.goto('/');
    await hit('케이스로 계획 만들기');
    await fill('실제 나이','37');
    expect(await page.evaluate(()=>localStorage.length)).toBe(0);
    await storageAction(page,'이 작업 자동 저장 켜기');
    await fill('실제 나이','42');
    await expect(page.getByText('자동 저장 완료',{exact:true})).toBeVisible();
    await page.close();
    const next=await context.newPage();
    await next.goto('/');
    await actions(next).hit('1회 상담·실천 안내');
    await storageAction(next,'이 작업 자동 저장 켜기');
    await actions(next).fill('방문 이유','합성 상담 복원');
    await expect(next.getByText('자동 저장 완료',{exact:true})).toBeVisible();
    expect(await next.evaluate(()=>JSON.stringify(localStorage))).not.toContain('합성 상담 복원');
    await actions(next).hit('백업·복원');
    await actions(next).hit('전체 백업');
    const pass='합성 파일 별도 비밀번호 1234';
    await next.getByLabel(/백업 비밀번호/).fill(pass);
    await actions(next).fill('비밀번호 확인',pass);
    const [dl]=await Promise.all([next.waitForEvent('download'),actions(next).hit('암호화 파일 받기')]);
    const buffer=await readFile(await dl.path());
    expect(buffer.subarray(0,5).toString()).toBe('EPSB2');
    const target=await browser.newPage({baseURL:info.project.use.baseURL,viewport:{width,height:900},hasTouch:width<1000});
    await target.goto('/');
    const t=actions(target);
    await t.hit('백업·복원');
    await target.getByLabel('백업 파일').setInputFiles({name:'all.epsb',mimeType:'application/octet-stream',buffer});
    await target.getByLabel(/백업 비밀번호/).fill(pass);
    await t.hit('파일 확인');
    await expect(target.getByRole('dialog')).toContainText('계획 1건 · 상담 1건');
    await storageAction(target,'이 브라우저에 복원');
    await expect(target.getByRole('dialog')).toContainText('추가 2건');
    await t.hit('닫기');
    await t.hit('저장한 작업 불러오기');
    await expect(t.field('실제 나이')).toHaveValue('42');
    await target.reload();
    await t.hit('1회 상담·실천 안내');
    await storageAction(target,'보관한 상담 열기');
    await target.getByRole('button',{name:/보관 번호 .* 열기/}).click();
    await t.hit('현재 화면 닫고 전환');
    await expect(t.field('방문 이유')).toHaveValue('합성 상담 복원');
    await t.fits();
    await target.close();
  });
});
