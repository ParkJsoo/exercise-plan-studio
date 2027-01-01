import { openMemberSections } from './memberSections';
import { expect, test, type Page } from '@playwright/test';

async function prepareImport(page:Page,width:number,source:string,weeks=2, gear:string[]=[]) {
  await page.setViewportSize({width,height:844});
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/?view=tools');
  await page.getByRole('button',{name:/기존 계획 검토하기/}).click();
  await expect(field('기존 계획 원문')).toBeVisible();
  const nav=page.getByRole('navigation',{name:'정보 입력 이동'});
  const compact=await nav.isVisible();
  if(compact)await button('회원 정보').click();
  await openMemberSections(page,'training','check');
  for(const [key,value] of Object.entries({'실제 나이':'39','주당 가능 횟수':'2','회당 가능 시간 (분)':'40',
    '운동 경험·수행 가능한 동작':'합성 동작 시연','현재 활동·확인한 기능':'합성 현재 일상 이동'}))
    await field(key).fill(value);
  await page.getByRole('checkbox',{name:'의자',exact:true}).check();
  if (gear.length) {
    await page.getByLabel('장비 분류',{exact:true}).selectOption('머신');
    for (const name of gear) await page.getByRole('checkbox',{name,exact:true}).check();
  }
  for(const key of ['기본 정보·환경','현재 증상·건강 확인','운동 제한']){
    await field('확인 상태 · '+key).selectOption(key==='기본 정보·환경'?'confirmed':'not_applicable');
    await field('출처 · '+key).fill('합성 직접 확인');
    await field('확인일 · '+key).fill('2026-12-12');
  }
  await field('내용 · 기본 정보·환경').fill('합성 환경 대조');
  if(compact)await nav.getByRole('button',{name:'계획 준비'}).click();
  await field('계획 시작일').fill('2026-12-30');
  await field('계획 기간 (주)').fill(String(weeks));
  await field('기존 계획 원문').fill(source);
  await button('원문 읽고 확인하기').click();
  const sourceCheck=page.getByRole('checkbox',{name:/원문과 일정/});
  await sourceCheck.check();
  const review=async()=>{
    if(compact)await page.getByRole('navigation',{name:'작업 패널 이동'}).getByRole('button',{name:'검토·확정'}).click();
    await button('전체 계획 검토').click();
  };
  await review();
  return {field,button,sourceCheck,review,quick:(context:string,key:string)=>field('검토 입력 · '+context+' · '+key)};
}

for(const width of [390,768,1440])test(width+'px 검토에서 바로 입력 · 23칸, 원문 재대조와 확정',async({page},info)=>{
  const {button,quick,field,sourceCheck}=await prepareImport(page,width,
    '2026-12-30\n의자 앉았다 일어나기 2세트 8회; 휴식 45초\n힙 브리지 2세트 6회; 휴식 60초\n2027-01-06\n힙 브리지 2세트 7회; 휴식 60초\n의자 앉았다 일어나기');
  const inputs=page.locator('.quick-review-value input');
  await expect(inputs).toHaveCount(23);
  await button('남은 입력으로 이동').click();
  await expect(inputs.first()).toBeFocused();
  await inputs.first().press('Enter');
  await expect(inputs.nth(1)).toBeFocused();
  await page.screenshot({path:info.outputPath('missing.png')});
  const target='2027-01-06 2회차 2번 운동 의자 앉았다 일어나기';
  await quick(target,'세트').fill('2');
  await expect(field('세션 날짜')).toHaveValue('2027-01-06');
  await expect(page.locator('.review-status')).toHaveText('평가 갱신 필요 · 이전 결과');
  await expect(button('회원용 계획 확정')).toBeHidden();
  await expect(page.locator('.source-review input[type=checkbox]')).not.toBeChecked();
  await quick(target,'세트당 반복').fill('9');
  await quick(target,'세트 사이 휴식 (초)').fill('0');
  await expect(quick(target,'세트 사이 휴식 (초)')).toHaveValue('0');
  await quick(target,'세트 사이 휴식 (초)').fill('51');
  for(const context of ['2026-12-30 1회차 1번 운동 의자 앉았다 일어나기',
    '2026-12-30 1회차 2번 운동 힙 브리지','2027-01-06 2회차 1번 운동 힙 브리지',target]){
    const chair=context.endsWith('일어나기');
    for(const [key,value] of Object.entries({
      '운동 목적':chair?'하체 밀기':'엉덩관절 펴기','강도·척도':'자각적 노력 0~10 중 4',
      '부하 또는 현장 부하 결정 방법':'추가 중량 없이 실시',
      '수행 설명':chair?'안정된 의자에서 반동 없이 일어나기':'발로 바닥을 밀어 골반 들기',
      '조절·중단·재확인 조건':'새 통증 시 중단하고 담당자 확인',
    })) await quick(context,key).fill(value);
  }
  await expect(page.locator('.review-quick-lead')).toContainText('입력 완료');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath('review-edit.png')});
  await button('원문 대조 후 재검토').click();
  await expect(sourceCheck).toBeVisible();
  await expect(sourceCheck).not.toBeChecked();
  await sourceCheck.check();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await expect(page.locator('.quick-review-value')).toHaveCount(0);
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await button('회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toContainText('2세트 × 9회');
  await expect(page.locator('.member-output')).toContainText('51초');
});

test('검토에서 바로 입력 · 같은 날짜와 운동도 회차별로 수정하고 기존 입력으로 이동',async({page})=>{
  const {quick,button,field,review}=await prepareImport(page,390,
    '2026-12-30\n맨몸 스쿼트 2세트; 휴식 55초\n2026-12-30\n맨몸 스쿼트 3세트; 휴식 65초');
  const first='2026-12-30 1회차 1번 운동 맨몸 스쿼트';
  const last='2026-12-30 2회차 1번 운동 맨몸 스쿼트';
  await quick(last,'세트당 반복').fill('7');
  await expect(quick(first,'세트당 반복')).toHaveValue('');
  await button('이동 · '+last+' 세트당 반복 수정').press('Enter');
  await expect(field('세트당 반복')).toBeFocused();
  await expect(field('세트당 반복')).toHaveValue('7');
  await expect(field('세트')).toHaveValue('3');
  await field('세트당 반복').fill('8');
  await expect(page.locator('.quick-review-value')).toHaveCount(0);
  await review();
  await expect(quick(last,'세트당 반복')).toHaveCount(0);
  await expect(quick(first,'세트당 반복')).toHaveValue('');
});

test('가져온 운동에서 미정 표기를 원문과 다시 대조해도 확정할 수 없다',async({page})=>{
  const {button,sourceCheck}=await prepareImport(page,390,'2026-12-30\n의자 앉았다 일어나기 2세트 8회; 휴식 45초');
  const values=page.locator('.quick-review-value input');
  await expect(values).toHaveCount(5);
  for(const [i,text] of ['미정','?','보류','미확인','확인 필요'].entries())await values.nth(i).fill(text);
  await button('원문 대조 후 재검토').click();
  await sourceCheck.check();
  await expect(page.locator('.review-quick-lead')).toContainText('바로 입력할 값 5개');
  await expect(button('회원용 계획 확정')).toBeHidden();
});

const dates=['2026-12-30','2027-01-06','2027-01-13','2027-01-20'];
const chair='의자 앉았다 일어나기';
const bridge='힙 브리지';
function weeklySource(exception=false) {
  return dates.map((date,i)=>[
    date,chair+' 2세트 '+(exception && i===2?9:8)+'회; 휴식 45초',bridge+' 2세트 6회; 휴식 60초',
  ].join('\n')).join('\n');
}
type Quick=Awaited<ReturnType<typeof prepareImport>>['quick'];
function repeatedMovement(page:Page,quick:Quick,name:typeof chair|typeof bridge) {
  const context=(i:number)=>dates[i]+' '+(i+1)+'회차 '+(name===chair?1:2)+'번 운동 '+name;
  const row=page.locator('.review-sidebar li').filter({has:quick(context(0),'운동 목적')});
  const values={
    '운동 목적':name===chair?'하체 밀기':'엉덩관절 펴기',
    '강도·척도':'자각적 노력 0~10 중 4',
    '부하 또는 현장 부하 결정 방법':'추가 중량 없이 실시',
    '수행 설명':name===chair?'안정된 의자에서 반동 없이 일어나기':'발로 바닥을 밀어 골반 들기',
    '조절·중단·재확인 조건':'새 통증 시 중단하고 담당자 확인',
  };
  const button=(label:string)=>row.getByRole('button',{name:label,exact:true});
  const choice=(i:number)=>row.getByRole('checkbox',{name:new RegExp(dates[i])});
  return {
    async fill(){
      for(const [label,value] of Object.entries(values))await quick(context(0),label).fill(value);
    },
    async select(rounds:number[]){
      await button('다른 회차에 적용').click();
      for(const i of rounds){
        await expect(choice(i)).not.toBeChecked();
        await choice(i).check();
      }
    },
    async verify(rounds:number[],filled:boolean){
      for(const i of rounds)for(const [label,value] of Object.entries(values))
        await expect(quick(context(i),label)).toHaveValue(filled?value:'');
    },
    choice,apply:(count:number)=>button('선택한 '+count+'회차에 적용'),
  };
}

for(const width of [390,768,1440])test(width+'px 4주 40칸 · 운동별 반복 입력을 취소하고 재적용한 뒤 원문 대조와 확정',async({page},info)=>{
  const {quick,button,field,sourceCheck}=await prepareImport(page,width,weeklySource(),4);
  await expect(page.locator('.quick-review-value input')).toHaveCount(40);
  const remaining=[1,2,3];
  for(const name of [chair,bridge] as const){
    const movement=repeatedMovement(page,quick,name);
    await movement.fill();
    await movement.select(remaining);
    await movement.verify(remaining,false);
    if(name===chair){
      await movement.apply(3).evaluate(el=>el.scrollIntoView({block:'center'}));
      await page.screenshot({path:info.outputPath('repeat.png')});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      await movement.apply(3).click();
      await movement.verify(remaining,true);
      await repeatedMovement(page,quick,bridge).verify([0,...remaining],false);
      await button('적용 취소').click();
      await movement.verify([0],true);
      await movement.verify(remaining,false);
      await movement.select(remaining);
    }
    await movement.apply(3).click();
    await movement.verify([0,...remaining],true);
  }
  await expect(button('회원용 계획 확정')).toBeHidden();
  await button('원문 대조 후 재검토').click();
  await expect(sourceCheck).not.toBeChecked();
  await sourceCheck.check();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await expect(page.locator('.quick-review-value')).toHaveCount(0);
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await button('회원용 계획 확정').click();
  const exercises=page.locator('.member-output .output-exercise');
  await expect(exercises.filter({hasText:'안정된 의자에서 반동 없이 일어나기'})).toHaveCount(4);
  await expect(exercises.filter({hasText:'발로 바닥을 밀어 골반 들기'})).toHaveCount(4);
});

test('4주 반복 입력 · 반복 횟수가 다른 3회차는 적용 대상에서 제외하고 원문과 빈칸을 유지한다',async({page})=>{
  const {quick,button}=await prepareImport(page,390,weeklySource(true),4);
  const movement=repeatedMovement(page,quick,chair);
  await movement.fill();
  await movement.select([1,3]);
  await expect(movement.choice(2)).toHaveCount(0);
  await expect(page.locator('.repeat-edit')).toContainText('2027-01-13 · 3회차 제외 · 실행량이나 휴식이 다름');
  await movement.apply(2).click();
  await movement.verify([0,1,3],true);
  await movement.verify([2],false);
  const exception=page.locator('.review-sidebar li').filter({has:quick(dates[2]+' 3회차 1번 운동 '+chair,'운동 목적')});
  await expect(exception.locator('.quick-review-quote')).toContainText('2세트 9회');
  await expect(button('회원용 계획 확정')).toBeHidden();
});

test('복원한 계획의 회차 또는 운동 식별자가 중복이면 여러 회차에 적용하지 않는다',async()=>{
  const {blankMember}=await import('../src/studio/model');
  const {readPlanText}=await import('../src/studio/importer');
  const {repeatCandidates}=await import('../src/studio/repeatEdits');
  const {plan}=readPlanText(weeklySource(),blankMember(),dates[0],4);
  const [a,b,c]=plan.sessions;
  const source=a.exercises[0];
  Object.assign(source,{purpose:'하체 밀기',instructions:'의자에서 반동 없이',intensity:'편하게',load:'맨몸',adjustment:'불편하면 중단'});
  const options=()=>repeatCandidates(plan,a,source);
  expect(options().filter(row=>!row.reason)).toHaveLength(3);
  c.date=b.date;
  expect(options().slice(0,2).map(o=>o.round)).toEqual([2,3]);
  b.exercises.push({...b.exercises[0],id:'second'});
  expect(options().filter(o=>o.session===b && !o.reason)).toHaveLength(0);
  const id=c.id;
  c.id=b.id;
  expect(options()).toEqual([]);
  c.id=id;
  c.exercises[1].id=b.exercises[0].id;
  expect(options()).toEqual([]);
});

for(const width of [390,768,1440])test(width+'px 같은 운동이 모두 제외되면 회차별 이유와 기존 입력을 확인한다',async({page},info)=>{
  const {quick}=await prepareImport(page,width,weeklySource(true),4);
  const second=quick(dates[1]+' 2회차 1번 운동 '+chair,'수행 설명');
  const fourth=quick(dates[3]+' 4회차 1번 운동 '+chair,'강도·척도');
  await second.fill('팔걸이 사용');
  await fourth.fill('시범과 같은 강도');
  const movement=repeatedMovement(page,quick,chair);
  await movement.fill();
  const reasons=page.locator('.repeat-reasons');
  await reasons.locator('summary').click();
  await expect(reasons).toContainText('2회차 · 1번 운동 — 이미 입력한 내용이 있음');
  await expect(reasons).toContainText('3회차 · 1번 운동 — 실행량이나 휴식이 다름');
  await expect(reasons).toContainText('4회차 · 1번 운동 — 이미 입력한 내용이 있음');
  await expect(page.getByRole('button',{name:'다른 회차에 적용',exact:true})).toHaveCount(0);
  await expect(second).toHaveValue('팔걸이 사용');
  await expect(fourth).toHaveValue('시범과 같은 강도');
  await reasons.screenshot({path:info.outputPath('reasons.png')});
  await fourth.fill('');
  await movement.select([3]);
  await movement.apply(1).click();
  await movement.verify([3],true);
  await expect(second).toHaveValue('팔걸이 사용');
});

const machineDates=['2026-12-30','2027-01-02','2027-01-06','2027-01-09','2027-01-13','2027-01-16','2027-01-20','2027-01-23'];
const machines=['머신 레그 프레스','머신 체스트 프레스'];
const equipment=['레그 프레스 머신','체스트 프레스 머신'];
function machineSource(labels=machines) {
  return machineDates.map(d=>[d,labels[0]+' 2세트 8회; 휴식 75초',labels[1]+' 1세트 7회; 휴식 65초'].join('\n')).join('\n');
}
const commonText={
  purpose:'하체 밀기',intensity:'자각적 노력 0~10 중 4',load:'담당자와 부담 없이 수행할 무게 결정',
  instructions:'등을 지지하고 발판 밀기',adjustment:'불편하면 중단하고 담당자 확인',
};
async function machineExample(labels?:string[]) {
  const {blankMember,reviewPlan}=await import('../src/studio/model');
  const {readPlanText}=await import('../src/studio/importer');
  const {repeatCandidates}=await import('../src/studio/repeatEdits');
  const m=blankMember();
  m.information={status:'confirmed',confirmedAt:'2026-12-12',source:'합성',value:'사용 기종 대조'};
  m.equipment=equipment.slice();
  const {plan,notices}=readPlanText(machineSource(labels),m,machineDates[0],4);
  const [first,second]=plan.sessions;
  const source=first.exercises[0];
  const target=second.exercises[0];
  return {m,plan,notices,source,target,first,second,
    count:()=>reviewPlan(m,plan).findings.reduce((n,f)=>n+(['운동 실행 정보 부족','장비 확인 필요'].includes(f.title)?f.exerciseFields!.length:0),0),
    options:()=>repeatCandidates(plan,first,source,m).filter(row=>!row.reason),
  };
}

test('8회차 머신 · 정확한 별칭만 연결하고 원문과 실행량을 보존한다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const {m,plan,source,notices,count,options}=await machineExample(['레그프레스','체스트프레스']);
  expect(count()).toBe(80);
  expect(notices.filter(text=>text.includes('기종'))).toHaveLength(2);
  expect(source).toMatchObject({cardId:'machine-leg-press',equipment:equipment[0],sourceQuote:'레그프레스 2세트 8회; 휴식 75초'});
  expect(plan.sessions[7].exercises[1]).toMatchObject({cardId:'machine-chest-press',sets:1,reps:7,restSeconds:65});
  Object.assign(source,commonText);
  expect(options()).toHaveLength(7);
  const parse=(name:string)=>readPlanText(name,m,machineDates[0],4).plan.sessions[0].exercises[0];
  for(const [name,id] of [['레그 프레스','machine-leg-press'],['체스트프레스 머신','machine-chest-press'],
    ['머신 시티드로우','machine-seated-row'],['힙쓰러스트 머신','machine-hip-thrust']]) {
    expect(parse(name+' 2세트 × 8회; 휴식 75초')).toMatchObject({cardId:id,sets:2,reps:8,restSeconds:75});
  }
  expect(parse('머신 레그 프레스 2세트 8회; 휴식 75초; 부하: 50kg; 강도: 자각적 노력 0~10 중 4')).toMatchObject({
    cardId:'machine-leg-press',load:'50kg',restSeconds:75,intensity:'자각적 노력 0~10 중 4'});
  expect(parse('레그프레스')).toMatchObject({sets:null,reps:null,restSeconds:null});
  for (const text of ['힙 쓰러스트','시티드 로우','덤벨 체스트프레스','인클라인 체스트 프레스','한 발 레그프레스',
    '레그프레스 또는 체스트프레스','레그프레스 2세트 8회; 장비: 밴드','체스트프레스 1세트 7회; 수행: 원암',
    '머신 레그 프레스 1발씩 2세트 8회','머신 레그 프레스 2세트 8회 후 머신 체스트 프레스','머신 레그 프레스 2세트 8회; 장비: 밴드',
    '오른쪽 레그프레스','체스트프레스 5kg','원암 머신 체스트 프레스','머신 레그 프레스 금지','머신','레그프레스 금지'])
    expect(parse(text).cardId,text).not.toMatch(/^machine-/);
});

test('머신 반복 · 회원 장비와 개별 부하·설정·운동별 합의를 섞지 않는다',async()=>{
  const {m,source,target,second,options,count}=await machineExample();
  expect(count()).toBe(80);
  Object.assign(source,commonText);
  expect(options()).toHaveLength(7);
  source.load='확인한 장비에서 담당자와 부하 결정';
  expect(options()).toHaveLength(7);
  for (const patch of [{load:'20kg'}, {instructions:'좌석 3번'}, {intensity:'RPE 7'},
      {instructions:'직전 부하 유지'}, {load:'이십 킬로그램'}, {instructions:'오늘만 실시'}, {adjustment:'이번 회차 1세트만'}, {load:'원판 두 장'},
      {load:'좌석은 A로 고정'},{load:'핀을 B에 맞추세요'},{instructions:'이 날만 한쪽씩 실시'},{instructions:'금요일은 강도를 달리'},{load:'시트 A로 고정'},{instructions:'핀 B에 맞추세요'},{load:'중량 십오 킬로'},{instructions:'중량: 이십오 킬로'},{instructions:'60퍼센트로 실시'},{load:'오늘은 가볍게 진행'}]) {
    Object.assign(source,commonText,patch);
    expect(options(),JSON.stringify(patch)).toEqual([]);
  }
  Object.assign(source,commonText);
  m.equipment=[equipment[1]];
  expect(options()).toEqual([]);
  m.equipment=equipment.slice();
  m.information.status='unknown';
  expect(options()).toEqual([]);
  m.information.status='confirmed';
  m.trainingProfile={familiarResistanceIds:[],maxAerobicMinutes:null,maxResistanceSets:null,aerobicCardId:null,
    resistanceRecords:[{cardId:'machine-chest-press',equipmentKey:'합성',agreementOnly:true,performedOn:'',source:'',
      observed:{sets:null,reps:null,restSeconds:null},start:{sets:2,reps:5,restSeconds:80}}]};
  expect(options()).toHaveLength(7);
  m.trainingProfile.resistanceRecords![0].cardId=source.cardId;
  expect(options()).toEqual([]);
  delete m.trainingProfile;
  const before=structuredClone(target);
  source.load='확인한 장비에서 담당자와 부하 결정';
  expect(options()).toHaveLength(7);
  for (const patch of [{load:'내 기록 25 kg'},{sets:3},{restSeconds:60},{sourceQuote:source.sourceQuote+'; 주의: 증량 금지'},
      {equipment:equipment[1]},{startBinding:{cardId:target.cardId,equipmentKey:'선택'}},{blockMinutes:10}]) {
    second.exercises[0]={...before,...patch};
    expect(options().map(r=>r.session.id)).not.toContain(second.id);
  }
});

test('머신 반복 · 장소별 같은 배정과 설정에서만 가능하고 장소·단위·규격·가용성 예외를 제외한다',async()=>{
  const {m,plan,source,target,second,options}=await machineExample();
  const {startInventory,requirement,stock}=await import('../src/studio/inventory');
  m.inventory=startInventory(m);
  const place=m.inventory.places[0];
  const item=place.items[0];
  const other=stock(item.equipment);
  place.items.push(other);
  Object.assign(source,commonText);
  expect(options()).toEqual([]);
  for (const s of plan.sessions) {
    s.placeId=place.id;
    s.exercises[0].allocation={primary:requirement(item)};
  }
  expect(options()).toHaveLength(7);
  second.placeId='다른 장소';
  expect(options()).toHaveLength(6);
  second.placeId=place.id;
  for (const row of [requirement(other),requirement(item,2),{...requirement(item),detail:'다른 규격'}]) {
    target.allocation={primary:row};
    expect(options()).toHaveLength(6);
  }
  target.allocation={primary:requirement(item)};
  item.access='unknown';
  expect(options()).toEqual([]);
});

for (const width of [390,768,1440]) test(width+'px 머신 8회차 · 직접 작성 10칸과 확인 후 재사용 70칸',async({page},info)=>{
  const source=machineSource(width===1440?machines:['레그프레스','체스트프레스']);
  const {button,field,sourceCheck,quick}=await prepareImport(page,width,source,4,equipment);
  const inputs=page.locator('.quick-review-value input');
  await expect(inputs).toHaveCount(80);
  const blanks=page.locator('.quick-review-value input[data-missing="true"]');
  for (const i of [0,1]) {
    const context=(round:number)=>machineDates[round]+' '+(round+1)+'회차 '+(i+1)+'번 운동 '+machines[i];
    const row=page.locator('.review-sidebar li').filter({has:quick(context(0),'운동 목적')});
    const values={
      '운동 목적':i?'상체 밀기':commonText.purpose,
      '강도·척도':commonText.intensity,
      '부하 또는 현장 부하 결정 방법':commonText.load,
      '수행 설명':i?'등을 지지하고 손잡이 밀기':commonText.instructions,
      '조절·중단·재확인 조건':commonText.adjustment,
    };
    for (const [key,value] of Object.entries(values)) await quick(context(0),key).fill(value);
    const open=()=>row.getByRole('button',{name:'다른 회차에 적용',exact:true}).click();
    const all=()=>row.getByRole('button',{name:'가능한 7회차 모두 선택',exact:true}).click();
    const check=row.getByRole('checkbox',{name:/선택한 회차 모두 같은 기종/});
    const apply=row.getByRole('button',{name:'선택한 7회차에 적용',exact:true});
    await open();
    await expect(check).toBeDisabled();
    await all();
    await expect(check).not.toBeChecked();
    await expect(apply).toBeDisabled();
    await check.check();
    if (i===0) {
      await expect(blanks).toHaveCount(75);
      const last=row.getByRole('checkbox',{name:/2027-01-23/});
      await last.uncheck();
      await last.check();
      await expect(check).not.toBeChecked();
      await expect(apply).toBeDisabled();
      await check.check();
      await row.locator('.repeat-edit').evaluate(el=>el.scrollIntoView({block:'start'}));
      await row.locator('.repeat-edit').screenshot({path:info.outputPath('machine-repeat.png')});
      await apply.click();
      await expect(blanks).toHaveCount(40);
      await button('적용 취소').click();
      await expect(blanks).toHaveCount(75);
      await open();
      await all();
      await expect(check).not.toBeChecked();
      await check.check();
    }
    await apply.click();
    await expect(blanks).toHaveCount(i===0?40:0);
    for(const [key,value] of Object.entries(values)) await expect(quick(context(7),key)).toHaveValue(value);
  }
  await expect(button('회원용 계획 확정')).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await button('원문 대조 후 재검토').click();
  await expect(sourceCheck).not.toBeChecked();
  await sourceCheck.check();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await button('회원용 계획 확정').click();
  const exercises=page.locator('.member-output .output-exercise');
  await expect(exercises.filter({hasText:commonText.instructions})).toHaveCount(8);
  await expect(exercises.filter({hasText:'등을 지지하고 손잡이 밀기'})).toHaveCount(8);
});

test('축약한 머신 이름의 상한도 원문을 대조하기 전에는 반복 적용과 확정을 막는다',async()=>{
  const {m,plan,source,options}=await machineExample(['레그프레스','체스트프레스']);
  Object.assign(source,commonText);
  const {reviewPlan}=await import('../src/studio/model');
  for(const memo of ['레그프레스 최대 1세트','체스트프레스 5회 이내','레그 프레스 머신 1세트만']){
    m.information.value=memo;
    expect(options(),memo).toEqual([]);
    expect(reviewPlan(m,plan).findings.some(f=>f.blocking && f.memberField==='memoDose'),memo).toBe(true);
  }
});

test('휴대폰에서 원문만 검토하면 회원 정보 누락을 모아 보여 주고 해당 입력으로 이동한다',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.goto('/?view=tools');
  await click('기존 계획 검토하기');
  await page.getByLabel('기존 계획 원문',{exact:true}).fill('2026-12-21\n점심시간 걷기 15분');
  await page.getByLabel('계획 시작일',{exact:true}).fill('2026-12-16');
  await click('원문 읽고 확인하기');
  await click('검토·확정');
  await click('전체 계획 검토');
  const list=page.getByRole('list',{name:'현재 검토 결과'});
  await expect(list.locator('.member-omission')).toHaveCount(7);
  await expect(list).not.toContainText('확인 확인 필요');
  await expect(list.getByText('현재 증상·건강 확인 필요',{exact:true})).toBeVisible();
  await expect(list.getByText('읽힌 계획 확인 대기',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeHidden();
  await click('운동 제한 확인하기');
  await expect(page.getByLabel('확인 상태 · 운동 제한',{exact:true})).toBeFocused();
});

test('회원 대화 중 운동 카드에서 직접 선택한 항목만 적용하고 원문을 다시 대조한다',async({page})=>{
  const {button,sourceCheck}=await prepareImport(page,390,'2026-12-30\n점심시간 걷기 15분');
  const choices=page.locator('.review-wording');
  await button('운동 카드에서 골라 쓰기').click();
  await expect(choices).toContainText('점심시간 걷기 15분');
  await expect(choices.getByRole('checkbox')).toHaveCount(6);
  await expect(button('선택한 0개 입력')).toBeDisabled();
  await choices.getByRole('checkbox',{name:/유산소 활동/}).check();
  await button('문구 접기').click();
  await expect(page.locator(".source-review input[type=checkbox]")).toBeChecked();
  await button('운동 카드에서 골라 쓰기').click();
  await expect(button('선택한 0개 입력')).toBeDisabled();
  await choices.getByRole('checkbox',{name:/유산소 활동/}).check();
  await button('선택한 1개 입력').click();
  await expect(page.locator(".source-review input[type=checkbox]")).not.toBeChecked();
  await expect(page.locator('.quick-review-value input[data-missing=true]')).toHaveCount(5);
  await button('운동 카드에서 골라 쓰기').click();
  await expect(choices.getByRole('checkbox')).toHaveCount(5);
  for (const check of await choices.getByRole('checkbox').all()) await check.check();
  await button('선택한 5개 입력').click();
  await expect(page.locator('.review-quick-lead')).toContainText('입력 완료');
  await expect(button('회원용 계획 확정')).toBeHidden();
  await button('원문 대조 후 재검토').click();
  await expect(sourceCheck).not.toBeChecked();
  await sourceCheck.check();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
});

test('운동 문구와 휴식을 함께 선택해도 적용 전에는 바뀌지 않으며 제외한 한 칸으로 이동한다',async({page})=>{
  const {button,sourceCheck}=await prepareImport(page,390,'2026-12-30\n점심시간 걷기 15분');
  const choices=page.locator('.review-wording');
  const blanks=page.locator('.quick-review-value input[data-missing=true]');
  await button('운동 카드에서 골라 쓰기').click();
  await button('문구 5개와 휴식 0초 선택').click();
  await expect(blanks).toHaveCount(6);
  await expect(page.locator(".source-review input[type=checkbox]")).toBeChecked();
  await choices.getByRole('button',{name:'선택 모두 해제'}).click();
  await expect(choices.locator('input:checked')).toHaveCount(0);
  await button('문구 5개와 휴식 0초 선택').click();
  await choices.getByRole('checkbox',{name:/수행 설명/}).uncheck();
  await button('선택한 5개 입력').click();
  await expect(blanks).toHaveCount(1);
  await expect(blanks).toBeFocused();
  await expect(page.locator(".source-review input[type=checkbox]")).not.toBeChecked();
  await blanks.fill('매장 통로를 왕복하고 계산대 앞에서 돌아오세요');
  await button('원문 대조 후 재검토').click();
  await sourceCheck.check();
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
});
