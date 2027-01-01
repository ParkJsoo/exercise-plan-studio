import { openStorage, storageAction } from './vaultTask';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { blankMember, generatePlan, finalizePlan, reviewPlan } from '../src/studio/model';
import { createBackup, inspectBackup, checkTarget, type BackupSource } from '../src/studio/backup';
import { WORKSPACE_STORAGE_KEY } from '../src/studio/storage';
import { newVisit, reviewVisit, finalizeVisit } from '../src/studio/visitModel';
import { visitPrefix } from '../src/studio/visitStorage';

const password='테스트 전용 합성 비밀번호';
const key=WORKSPACE_STORAGE_KEY+'.'+crypto.randomUUID();
function planSource() {
  const fact={status:'confirmed' as const,value:'제한 없음',source:'합성',confirmedAt:'2026-12-11'};
  const member={...blankMember(),age:35,experience:'합성 초보',activity:'주 2회 걷기',daysPerWeek:2,minutes:30,goal:'strength' as const,health:{...fact,status:'not_applicable' as const,value:''},restrictions:{...fact,status:'not_applicable' as const,value:''},information:{...fact,value:'확인됨'}};
  const plan=generatePlan(member,'2026-12-14',2);
  const snapshot=finalizePlan(member,plan,reviewPlan(member,plan),'합성');
  const data={version:1 as const,setup:{mode:'new' as const,source:'',startDate:plan.startDate,weeks:2},member,plan,body:null,bodyRevision:0,finals:[{snapshot,body:null}]};
  return {kind:'plan' as const,key,data};
}

test('기간 계획의 확정 이력과 상담의 전달 기록이 그대로 복원되며 동일 번호 충돌을 구분한다',async()=>{
  const draft={...newVisit('2026-12-12'),reason:'결과 설명',question:'다음 확인 사항은?',nextCheck:'같은 조건인지 확인',summary:'함께 확인한 내용',professional:'합성',teachBack:'질문을 들음'};
  const final=finalizeVisit(draft,reviewVisit(draft));
  const receipt={method:'paper' as const,by:'담당자',at:final.confirmedAt};
  const sources:BackupSource[]=[planSource(),{kind:'visit',key:visitPrefix+draft.id,data:{version:1,draft,entries:[{final,receipt}],handoffAt:null}}];
  const duplicate=structuredClone(sources[1]);
  if (duplicate.kind==='visit') {
    duplicate.data.entries.push({final:{...final,id:crypto.randomUUID()},receipt:null});
    await expect(createBackup(duplicate,password)).rejects.toThrow('확정');
  }
  for(const source of sources) {
    const file=await createBackup(source,password);
    const result=await inspectBackup(file,password);
    expect(result.count).toBe(1);
    expect(JSON.parse(result.raw)).toEqual(source.data);
    expect(()=>checkTarget({getItem:()=>result.raw},result,'')).toThrow('중복');
    expect(()=>checkTarget({getItem:()=>null},result,source.key)).toThrow('덮어쓰지');
    expect(()=>checkTarget({getItem:()=>'edited'},result,'')).toThrow('덮어쓰지');
  }
});
test('손상·다른 버전·크기 초과·원본 필드·확정 연결 오류와 임의 키를 거부한다',async()=>{
  const source=planSource();
  const file=await createBackup(source,password);
  const bytes=new Uint8Array(await file.arrayBuffer());
  bytes[60]^=1;
  await expect(inspectBackup(new Blob([bytes]),password)).rejects.toThrow('손상');
  bytes[4]=50;
  await expect(inspectBackup(new Blob([bytes]),password)).rejects.toThrow('버전');
  await expect(inspectBackup(new Blob([new Uint8Array(2200000)]),password)).rejects.toThrow('크기');
  await expect(createBackup({...source,key:'unrelated'},password)).rejects.toThrow('형식');
  const modified=structuredClone(source);
  modified.data.finals[0].snapshot.member.age=75;
  await expect(createBackup(modified,password)).rejects.toThrow('확정');
  for (const field of ['start','session'] as const) {
    const changed=structuredClone(source);
    const f=changed.data.finals[0].snapshot;
    if(field==='start') f.plan.startDate='';
    else f.plan.sessions[0].date='2027-02-01';
    f.review.key=JSON.stringify({...JSON.parse(f.review.key),plan:f.plan});
    await expect(createBackup(changed,password)).rejects.toThrow('확정');
  }
  Object.assign(source.data,{originalImage:'파일'});
  await expect(createBackup(source,password)).rejects.toThrow('형식');
});

for(const width of [390,820,1320]) test(width+'px 암호화 다운로드 후 새 브라우저에서 미저장 작업을 유지하며 복원',async({browser,browserName},info)=>{
  const visit=width===820;
  const options={baseURL:info.project.use.baseURL,viewport:{width,height:900},hasTouch:width<1000,isMobile:width<1000&&browserName!=='firefox'};
  const make=async()=>{
    const page=await browser.newPage(options);
    await page.goto('/?view=tools');
    const click=(name:string)=>page.getByRole('button',{name,exact:true})[width<1000?'tap':'click']();
    await click(visit?'항목별로 입력':'새 운동계획 만들기');
    return {page,click,field:page.getByLabel(visit?'방문 이유':'실제 나이',{exact:true})};
  };
  const a=await make();
  const value=visit?'방문자 확인용 합성 기록':'35';
  await a.field.fill(value);
  await openStorage(a.page);
  await a.click('백업·복원');
  await a.page.getByLabel(/백업 비밀번호/).fill(password);
  await a.page.getByLabel('비밀번호 확인').fill(password);
  const [dl]=await Promise.all([a.page.waitForEvent('download'),a.click('암호화 파일 받기')]);
  const buffer=await readFile(await dl.path());
  expect(buffer.toString()).not.toContain(visit?value:'member');
  await a.page.close();
  const {page,field,click}=await make();
  await field.fill('46');
  await openStorage(page);
  await click('백업·복원');await click('가져오기');
  await page.getByLabel('백업 파일').setInputFiles({name:dl.suggestedFilename(),mimeType:'application/octet-stream',buffer});
  await click('가져오기');
  const pass=page.getByLabel(/백업 비밀번호/);
  await pass.fill('wrong');await click('파일 확인');
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('손상');
  await pass.fill(password);await click('파일 확인');await expect(dialog).toContainText('확정 0건');
  await dialog.screenshot({path:info.outputPath('preview.png')});
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{Storage.prototype.setItem=original;throw new DOMException('quota','QuotaExceededError');};
  });
  await storageAction(page,'이 브라우저에 복원');await expect(dialog).toContainText('공간');
  expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  await storageAction(page,'이 브라우저에 복원');await expect(dialog).toContainText('복원 완료');await click('닫기');
  await expect(field).toHaveValue('46');
  expect(await page.evaluate(()=>Object.values(localStorage).some(x=>x.startsWith('EPSL1.')))).toBe(true);
  await openStorage(page);
  await click(visit?'보관한 상담 열기':'저장한 운동계획');
  if(visit) {
    await page.getByRole('button',{name:/보관 번호 .* 열기/}).click();
    await click('저장하지 않고 닫기');
  } else await page.getByRole('button',{name:/변경을 버리고 열기/}).click();
  await expect(field).toHaveValue(value);
  await page.close();
});
