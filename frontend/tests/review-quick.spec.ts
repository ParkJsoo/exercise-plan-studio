import { expect, test, type Page } from '@playwright/test';

async function prepareImport(page:Page,width:number,source:string,weeks=2) {
  await page.setViewportSize({width,height:844});
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/');
  await page.getByRole('button',{name:/기존 계획 검토하기/}).click();
  const nav=page.getByRole('navigation',{name:'정보 입력 이동'});
  const compact=await nav.isVisible();
  for(const [key,value] of Object.entries({'실제 나이':'39','주당 가능 횟수':'2','회당 가능 시간 (분)':'40',
    '운동 경험·수행 가능한 동작':'합성 동작 시연','현재 활동·확인한 기능':'합성 현재 일상 이동'}))
    await field(key).fill(value);
  await page.getByRole('checkbox',{name:'의자',exact:true}).check();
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
    await button('현재 계획 재검토').click();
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
  await expect(button('회원용 계획 확정')).toBeDisabled();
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
  await button(last+' 세트당 반복 수정').press('Enter');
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
  await expect(button('회원용 계획 확정')).toBeDisabled();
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
  await expect(button('회원용 계획 확정')).toBeDisabled();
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
  await expect(button('회원용 계획 확정')).toBeDisabled();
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
