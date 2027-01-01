import { openMemberSections } from './memberSections';
import {test,expect} from '@playwright/test';
import {blankMember} from '../src/studio/model';
import {startTug} from '../src/studio/assessment';
import {newVisit} from '../src/studio/visitModel';
import {visitPrefix} from '../src/studio/visitStorage';
import {WORKSPACE_STORAGE_KEY as id} from '../src/studio/storage';
import {resume,unlock,vaultAccess,vaultInfo,vaultKey} from '../src/studio/vault';
import {openStorage,storageAction,submitPassword,vaultPassword} from './vaultTask';

function legacy() {
  const plan={version:1,setup:{mode:'new',source:'합성 계획',startDate:'2026-12-14',weeks:2},
    member:{...blankMember(),age:43},plan:null,body:null,bodyRevision:0,finals:[]};
  const draft={...newVisit('2026-12-14'),reason:'합성 상담'};
  return {[id]:JSON.stringify(plan),[visitPrefix+draft.id]:JSON.stringify({version:1,draft,entries:[],handoffAt:null})};
}

test('TUG · 이전 초안의 관찰 항목은 삭제 확인을 취소하면 저장·복원 후에도 남는다',async({page})=>{
  const saved=JSON.parse(legacy()[id]);
  saved.member.assessments=[{...startTug(), signs:['발을 끎']}];
  await page.goto('/?view=tools');
  await page.evaluate(data=>Object.assign(localStorage,data),{[id]:JSON.stringify(saved)});
  const open=async()=>{
    await storageAction(page,'저장한 운동계획');
    await openMemberSections(page,'training');
    await page.getByText(/보행 검사 TUG · 선택/).first().click();
    await page.getByText(/다시 확인할 구간과 관찰 기록/).click();
  };
  await open();
  const sign=page.getByLabel('발을 끎',{exact:true});
  await expect(sign).toBeChecked();
  page.once('dialog',dialog=>dialog.dismiss());
  await sign.click();
  await expect(sign).toBeChecked();
  await storageAction(page,'작업 저장');
  await page.reload();
  await open();
  await expect(sign).toBeChecked();
  page.once('dialog',dialog=>dialog.accept());
  await sign.click();
  await expect(sign).toHaveCount(0);
});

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
  await db.write(visit,original[visit],original[visit]);
  await expect(db.write(visit,original[visit],original[visit]+' ')).rejects.toThrow('덮어쓰지');
  store.set(visit,encrypted);
  await expect(db.read(visit)).rejects.toThrow('암호화');
  store.delete(vaultKey);
  await expect(db.write(id,original[id],encrypted)).rejects.toThrow('덮어쓰지');
  expect(()=>vaultInfo(storage)).toThrow('암호화');
});

for(const width of [390,820,1320])test(width+'px 저장소 잠금, 비밀번호 오류와 취소 후 재시도, 상담과 계획 이동',async({page},info)=>{
  await page.setViewportSize({width,height:840});
  await page.goto('/?view=tools');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const click=(name:string)=>button(name).click();
  const dialog=page.locator('.vault-dialog');
  await page.evaluate(data=>Object.assign(localStorage,data),legacy());
  await click('저장한 운동계획');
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
  await click('저장한 운동계획');await submitPassword(page,'오류 검증을 위한 비밀번호');
  await expect(dialog.getByRole('alert')).toContainText('틀리거나');
  await click('취소');
  await storageAction(page,'저장한 운동계획');
  await expect(age).toHaveValue('44');
  await page.reload();
  await click('항목별로 입력');
  await expect(page.getByLabel('방문 이유',{exact:true})).toHaveValue('');
  await storageAction(page,'보관한 상담 열기');
  await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
  await click('선택한 상담 열기');
  await expect(page.getByLabel('방문 이유',{exact:true})).toHaveValue('합성 상담');
  await click('저장소 잠그기');await click('화면 닫고 잠그기');
  await expect(page.getByRole('heading',{name:'작업 선택'})).toBeVisible();
  const persisted=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  for(const text of ['합성 계획','합성 상담',vaultPassword,'member','draft'])expect(persisted).not.toContain(text);
});

test('잠금 정보도 쓸 수 없는 브라우저에서 기존 자료를 보존하며 파일로 구출한다',async({page})=>{
  await page.goto('/?view=tools');
  const original=legacy();
  await page.evaluate(data=>{
    Object.assign(localStorage,data);
    Storage.prototype.setItem=()=>{throw new DOMException('가득 참','QuotaExceededError');};
  },original);
  await storageAction(page,'저장한 운동계획');
  await expect(page.getByRole('alert')).toContainText('읽기 전용');
  await page.emulateMedia({media:'print'});
  await expect(page.getByText(/비밀번호가 설정되지 않았습니다/)).toBeHidden();
  await page.emulateMedia({media:'screen'});
  await expect(page.getByLabel('실제 나이',{exact:true})).toHaveValue('43');
  await openStorage(page);
  await page.getByRole('button',{name:'백업·복원'}).click();
  await page.getByLabel(/백업 비밀번호/).fill('합성 별도 파일 비밀번호입니다');
  await page.getByLabel('비밀번호 확인').fill('합성 별도 파일 비밀번호입니다');
  const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'암호화 파일 받기'}).click()]);
  expect(await file.failure()).toBeNull();
  expect(await page.evaluate(()=>({...localStorage}))).toEqual(original);
});

test('상담 전환 중 암호 창에 키보드로 접근하고 다른 탭의 잠금 경합 후 다시 저장한다',async({page,context})=>{
  await page.goto('/?view=tools');
  const other=await context.newPage();
  await other.goto('/?view=tools');
  await other.evaluate(()=>new Promise<void>(ready=>{
    void navigator.locks.request('studio-backup',()=>new Promise<void>(release=>{
      document.addEventListener('release-test-lock',()=>release(),{once:true});ready();
    }));
  }));
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('항목별로 입력');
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

test('저장 안내가 추가된 직후에도 펼친 저장 도구에서 한 번 클릭해 잠근다',async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  const age=page.getByLabel('실제 나이',{exact:true});
  await age.fill('44');
  await storageAction(page,'작업 저장');
  await openStorage(page);
  await age.fill('45');
  await storageAction(page,'작업 저장');
  await expect(page.getByRole('status').first()).toContainText('저장했습니다');
  await page.getByRole('button',{name:'저장소 잠그기'}).click();
  const dialog=page.getByRole('dialog',{name:'열린 저장소 잠그기'});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'입력 유지하고 잠그기'}).click();
  await expect(age).toBeHidden();
  await submitPassword(page);
  await expect(age).toHaveValue('45');
});

test('비밀번호 변경은 다른 탭의 미저장 입력을 가리고 새 암호로만 이어갈 수 있다',async({page,context})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  const age=page.getByLabel('실제 나이',{exact:true});
  await age.fill('44');
  await storageAction(page,'작업 저장');
  const other=await context.newPage();
  await other.goto('/?view=tools');
  await storageAction(other,'저장한 운동계획');
  const draft=other.getByLabel('실제 나이',{exact:true});
  await draft.fill('48');
  // Switch to the tab the user operates. Check the other tab's lock before
  // foregrounding it so a focus event cannot substitute for the lock signal.
  await page.bringToFront();
  await openStorage(page);
  await page.getByRole('button',{name:'저장소 관리'}).click();
  await expect(page.getByRole('dialog')).toContainText('평문 0건');
  const next='새 합성 비밀번호 246810';
  await page.getByLabel('현재 비밀번호').fill(vaultPassword);
  await page.getByLabel('새 비밀번호',{exact:true}).fill(next);
  await page.getByLabel('새 비밀번호 확인').fill(next);
  await page.getByRole('button',{name:'비밀번호 변경'}).click();
  await expect(other.getByRole('dialog')).toContainText('작업 화면이 잠겼습니다');
  await expect(draft).toBeHidden();
  await other.bringToFront();
  await submitPassword(other);
  await expect(other.getByRole('alert')).toContainText('틀리거나');
  await submitPassword(other,next);
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue('48');
  await page.bringToFront();
  await age.fill('45');
  await storageAction(page,'작업 저장');
  await expect(page.getByRole('status').first()).toContainText('저장했습니다');
  await other.bringToFront();
  await storageAction(other,'작업 저장');
  await expect(other.getByRole('alert')).toContainText('덮어쓰지');
  await page.bringToFront();
  const lock=page.getByRole('button',{name:'저장소 잠그기',exact:true});
  await lock.scrollIntoViewIfNeeded();
  await expect(lock).toBeInViewport();
  await lock.click();
  const closing=page.getByRole('dialog',{name:'열린 저장소 잠그기'});
  await expect(closing).toBeVisible();
  await closing.getByRole('button',{name:'화면 닫고 잠그기'}).click();
  await expect(draft).toBeHidden();
  await expect(other.getByRole('dialog')).toContainText('작업 화면이 잠겼습니다');
  await other.bringToFront();
  await submitPassword(other,next);
  await expect(draft).toBeVisible();
  await expect(draft).toHaveValue('48');
  await page.bringToFront();
  await page.getByRole('button',{name:'저장한 운동계획'}).click();
  await submitPassword(page,next);
  await expect(age).toHaveValue('45');
});

test('미사용 15분 후 저장 공간 오류가 나도 상담을 가리고 다시 열어 저장한다',async({page})=>{
  await page.clock.install();
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'항목별로 입력'}).click();
  await storageAction(page,'이 작업 자동 저장 켜기');
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(v.startsWith('EPSL1.'))throw new DOMException('quota','QuotaExceededError');
      return set.call(this,k,v);
    };
    document.addEventListener('restore-test-quota',()=>Storage.prototype.setItem=set);
  });
  const reason=page.getByLabel('방문 이유',{exact:true});
  await reason.fill('비공개 합성 초안');
  await page.clock.fastForward(901000);
  await expect(reason).toBeHidden();
  await expect(page.getByRole('dialog')).toContainText('자동 저장 실패');
  await page.evaluate(()=>document.dispatchEvent(new Event('restore-test-quota')));
  await submitPassword(page);
  await expect(reason).toHaveValue('비공개 합성 초안');
  await expect(page.getByText('자동 저장 완료',{exact:true})).toBeVisible();
});

test('평문 이전을 재시도한 직후 열린 상담을 저장하고 백업 창을 가린다',async({page})=>{
  await page.goto('/?view=tools');
  await page.evaluate(data=>{
    Object.assign(localStorage,data);
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(value.startsWith('EPSL1.') && key.includes('.visit.')){
        Storage.prototype.setItem=original;
        throw new DOMException('quota','QuotaExceededError');
      }
      original.call(this,key,value);
    };
  },legacy());
  const hit=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await hit('항목별로 입력');
  await expect(page.getByLabel('방문 이유',{exact:true})).toHaveValue('');
  await storageAction(page,'보관한 상담 열기');
  await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
  await hit('선택한 상담 열기');
  await openStorage(page);
  await hit('저장소 관리');
  await expect(page.getByRole('dialog')).toContainText('평문 1건');
  await page.getByLabel('현재 비밀번호').fill(vaultPassword);
  await hit('평문 이전 재시도');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('방문 이유',{exact:true}).fill('이전 후 변경');
  await storageAction(page,'이 상담 저장');
  await expect(page.getByRole('status').first()).toContainText('저장했습니다');
  await openStorage(page);
  await hit('백업·복원');
  await page.evaluate(key=>{localStorage.setItem(key+'.lock','test');window.dispatchEvent(new Event('storage'));},vaultKey);
  await expect(page.getByLabel(/백업 비밀번호/)).toBeHidden();
  await expect(page.getByRole('dialog')).toContainText('작업 화면이 잠겼습니다');
  await submitPassword(page);
  await expect(page.getByLabel(/백업 비밀번호/)).toBeVisible();
});

test('읽기 전용 탭은 다른 탭이 다른 암호로 설정해도 원래 임시 암호로 입력을 구출한다',async()=>{
  const map=new Map(Object.entries(legacy()));
  let full=true;
  const store={get length(){return map.size;},key:(i:number)=>[...map.keys()][i],
    getItem:(id:string)=>map.get(id)??null,setItem:(id:string,value:string)=>{
      if(full)throw Error();
      map.set(id,value);
    }} as Storage;
  const first=await unlock(store,vaultPassword,null);
  full=false;
  const second=await unlock(store,'다른 탭의 합성 비밀번호',null);
  const rescued=await resume(store,vaultPassword,first.proof,true);
  expect(rescued.detached).toBe(true);
  expect(map.get(vaultKey)).toBe(second.header);
  await expect(vaultAccess(store,rescued).read(id)).rejects.toThrow();
});

test('암호 확인 중 새 잠금 신호가 오면 뒤늦은 결과로 화면을 열지 않는다',async({page})=>{
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:'새 운동계획 만들기'}).click();
  await storageAction(page,'이 기기에 작업 저장');
  await page.getByRole('button',{name:'저장소 잠그기'}).click();
  await page.getByRole('button',{name:'입력 유지하고 잠그기'}).click();
  await page.evaluate(key=>{
    const derive=crypto.subtle.deriveKey.bind(crypto.subtle);
    crypto.subtle.deriveKey=(...args)=>{
      crypto.subtle.deriveKey=derive;
      localStorage.setItem(key+'.lock','new-lock');
      return derive(...args);
    };
  },vaultKey);
  await submitPassword(page);
  await expect(page.getByRole('alert')).toContainText('다른 탭에서 잠갔습니다');
  await expect(page.getByLabel('실제 나이',{exact:true})).toBeHidden();
  await submitPassword(page);
  await expect(page.getByLabel('실제 나이',{exact:true})).toBeVisible();
});
