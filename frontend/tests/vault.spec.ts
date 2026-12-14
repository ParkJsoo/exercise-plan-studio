import {test,expect} from '@playwright/test';
import {blankMember} from '../src/studio/model';
import {newVisit} from '../src/studio/visitModel';
import {visitPrefix} from '../src/studio/visitStorage';
import {WORKSPACE_STORAGE_KEY as id} from '../src/studio/storage';
import {unlock,vaultAccess,vaultInfo,vaultKey} from '../src/studio/vault';
import {storageAction,submitPassword,vaultPassword} from './vaultTask';

function legacy() {
  const plan={version:1,setup:{mode:'new',source:'합성 계획',startDate:'2026-12-14',weeks:2},
    member:{...blankMember(),age:43},plan:null,body:null,bodyRevision:0,finals:[]};
  const draft={...newVisit('2026-12-14'),reason:'합성 상담'};
  return {[id]:JSON.stringify(plan),[visitPrefix+draft.id]:JSON.stringify({version:1,draft,entries:[],handoffAt:null})};
}

test('기존 계획과 상담을 옮기다가 저장 공간이 부족해도 같은 암호로 재개한다',async()=>{
  const original=legacy(), visit=Object.keys(original)[1];
  const store=new Map(Object.entries({...original, unrelated:'다른 자료'}));
  let fail=true;
  const storage={get length(){return store.size;},key:(n:number)=>[...store.keys()][n],
    getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{
      if(fail&&k===visit)throw new Error('용량');store.set(k,v);
    }} as Storage;
  const partial=await unlock(storage,vaultPassword,null);
  const db1=vaultAccess(storage,partial);
  for(const [k,value] of Object.entries(original))expect((await db1.read(k)).raw).toBe(value);
  const retry=vaultAccess(storage,await unlock(storage,vaultPassword,partial.header));
  expect((await retry.read(id)).raw).toBe(original[id]);
  const encrypted=store.get(id)!;
  expect(encrypted).toMatch(/^EPSL1\./);
  expect(store.get(visit)).toBe(original[visit]);
  fail=false;
  const header=store.get(vaultKey)!;
  await expect(unlock(storage,'다른 비밀번호로 잘못 시도',header)).rejects.toThrow('비밀번호');
  expect(store.get(visit)).toBe(original[visit]);
  const db=vaultAccess(storage,await unlock(storage,vaultPassword,header));
  expect(vaultInfo(storage).legacy).toEqual([]);
  expect(store.get(id)).toBe(encrypted);
  expect(store.get('unrelated')).toBe('다른 자료');
  for(const [k,value] of Object.entries(original))expect((await db.read(k)).raw).toBe(value);
  store.set(visit,encrypted);
  await expect(db.read(visit)).rejects.toThrow('암호화');
  store.delete(vaultKey);
  await expect(db.write(id,original[id],encrypted)).rejects.toThrow('덮어쓰지');
  expect(()=>vaultInfo(storage)).toThrow('암호화');
});

for(const width of [390,820,1320])test(width+'px 저장소 잠금, 비밀번호 오류와 취소 후 재시도, 상담과 계획 이동',async({page},info)=>{
  await page.setViewportSize({width,height:840});
  await page.goto('/');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const dialog=page.locator('.vault-dialog');
  await page.evaluate(data=>Object.assign(localStorage,data),legacy());
  await click('저장한 작업 불러오기');
  await expect(dialog).toContainText('기존 자료 2건');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  await dialog.screenshot({path:info.outputPath('vault.png')});
  await submitPassword(page);
  const age=page.getByLabel('실제 나이',{exact:true});
  await expect(age).toHaveValue('43');
  expect(await page.evaluate(()=>Object.values(localStorage).filter(v=>v.startsWith('EPSL1.')).length)).toBe(2);
  await age.fill('44');await storageAction(page,'작업 저장');
  await age.fill('45');
  await click('저장소 잠그기');await click('현재 화면 유지');
  await expect(age).toHaveValue('45');
  await click('저장소 잠그기');await click('화면 닫고 잠그기');
  await expect(age).toHaveCount(0);
  await click('저장한 작업 불러오기');await submitPassword(page,'오류 검증을 위한 비밀번호');
  await expect(dialog.getByRole('alert')).toContainText('틀리거나');
  await click('취소');
  await storageAction(page,'저장한 작업 불러오기');
  await expect(age).toHaveValue('44');
  await page.reload();
  await click('1회 상담·실천 안내');
  await storageAction(page,'보관한 상담 열기');
  await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
  await click('현재 화면 닫고 전환');
  await expect(page.getByLabel('방문 이유',{exact:true})).toHaveValue('합성 상담');
  await click('저장소 잠그기');await click('화면 닫고 잠그기');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  const persisted=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  for(const text of ['합성 계획','합성 상담',vaultPassword,'member','draft'])expect(persisted).not.toContain(text);
});

test('잠금 정보도 쓸 수 없는 브라우저에서 기존 자료를 보존하며 파일로 구출한다',async({page})=>{
  await page.goto('/');
  const original=legacy();
  await page.evaluate(data=>{
    Object.assign(localStorage,data);
    Storage.prototype.setItem=()=>{throw new DOMException('가득 참','QuotaExceededError');};
  },original);
  await storageAction(page,'저장한 작업 불러오기');
  await expect(page.getByRole('alert')).toContainText('읽기 전용');
  await page.emulateMedia({media:'print'});
  await expect(page.getByText(/비밀번호가 설정되지 않았습니다/)).toBeHidden();
  await page.emulateMedia({media:'screen'});
  await expect(page.getByLabel('실제 나이',{exact:true})).toHaveValue('43');
  await page.getByRole('button',{name:'백업·복원'}).click();
  await page.getByLabel(/백업 비밀번호/).fill('합성 별도 파일 비밀번호입니다');
  await page.getByLabel('비밀번호 확인').fill('합성 별도 파일 비밀번호입니다');
  const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'암호화 파일 받기'}).click()]);
  expect(await file.failure()).toBeNull();
  expect(await page.evaluate(()=>({...localStorage}))).toEqual(original);
});

test('상담 전환 중 암호 창에 키보드로 접근하고 다른 탭의 잠금 경합 후 다시 저장한다',async({page,context})=>{
  await page.goto('/');
  const other=await context.newPage();
  await other.goto('/');
  await other.evaluate(()=>new Promise<void>(ready=>{
    void navigator.locks.request('studio-backup',()=>new Promise<void>(release=>{
      document.addEventListener('release-test-lock',()=>release(),{once:true});ready();
    }));
  }));
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('1회 상담·실천 안내');
  await page.getByLabel('방문 이유',{exact:true}).fill('합성 방문자');
  await click('다음 방문자 시작');
  await click('닫기 전 상담 저장');
  const dialog=page.getByRole('dialog',{name:'이 브라우저의 저장소 설정'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('저장소 비밀번호',{exact:true})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await storageAction(page,'닫기 전 상담 저장');
  await expect(page.getByRole('alert')).toContainText('다른 탭');
  await other.evaluate(()=>document.dispatchEvent(new Event('release-test-lock')));
  await other.close();
  await storageAction(page,'닫기 전 상담 저장');
  await expect(page.getByRole('status').first()).toContainText('저장했습니다');
  await click('현재 상담 유지');
  await expect(page.getByLabel('방문 이유',{exact:true})).toHaveValue('합성 방문자');
});
