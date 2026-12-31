import { openAlternatives } from './editorTools';
import { storageAction } from './vaultTask';
import {checkPrintSource} from './printComparison';
import {expect,test} from '@playwright/test';
import {
  aerobicConfirmation, alternativeObstacle, applyAlternative, blankMember, emptyPlan, makeExercise,
  proposeAlternatives, reviewPlan, sessionMinutes, type AlternativeRequest, type Member,
} from '../src/studio/model';

function example(card:'walk'|'cycle'='walk') {
  const fact={status:'confirmed' as const,source:'합성 면담',confirmedAt:'2025-01-01'};
  const member:Member={
    ...blankMember(), age:37, daysPerWeek:2, minutes:35, experience:'실내 유산소 경험', activity:'매주 운동',
    information:{...fact,value:'목표와 일정, 유산소 활동 확인'}, health:{...fact,value:'관련 문진 완료'},
    restrictions:{...fact,status:'not_applicable',value:''}, equipment:['맨몸','자전거'],
    trainingProfile:{familiarResistanceIds:[],aerobicCardId:card,maxAerobicMinutes:11,maxResistanceSets:null},
  };
  const plan=emptyPlan(member,'2027-02-01',1);
  plan.progression='주말에 수행 기록과 반응을 대조하고 진행 여부를 확인합니다.';
  plan.sessions=['2027-02-01','2027-02-04'].map((date,i)=>({
    date, id:'s'+i,title:'실내 운동',exercises:[
      {...makeExercise('warm-up'),minutes:4},
      {...makeExercise(card),minutes:8,instructions:'실내에서 대화 가능한 속도 유지',adjustment:'불편 시 중단 후 확인'},
      {...makeExercise('cool-down'),minutes:2.5},
    ],
  }));
  const request:AlternativeRequest={scope:'session',sessionId:'s0',objective:'extend_aerobic',
    reason:'이 회차 실내 이용 시간 확보',goal:'다른 운동 유지',targetMinutes:18,maxAddedAerobicMinutes:4};
  return {member,plan,request};
}

test('초기 분량을 직접 확인한 회차만 늘리고 진행 조건과 다른 지시를 보존한다',()=>{
  for (const card of ['walk','cycle'] as const) {
    const {member,plan,request}=example(card);
    expect(proposeAlternatives(member,plan,request)).toEqual([]);
    expect(alternativeObstacle(member,plan,request)).toContain('진행 조건');
    const check=aerobicConfirmation(member,plan,request)!;
    expect(check.minutes).toBe(10.5);
    expect(check.key).toMatch(/^[a-f\d-]{36}$/i);
    const consent={...request,aerobicConfirmationKey:check.key};
    expect(aerobicConfirmation(member,plan,consent)?.key).toBe(check.key);
    const [choice]=proposeAlternatives(member,plan,consent);
    expect(choice.changed).toContain('10분 30초');
    const next=applyAlternative(member,plan,choice);
    expect(sessionMinutes(next.sessions[0])).toBe(18);
    const expected=structuredClone(plan);
    expected.revision++;
    expected.sessions[0].exercises[1].minutes=10.5;
    expect(next).toEqual(expected);
    expect(plan.sessions[0].exercises[1].minutes).toBe(8);
    expect(reviewPlan(member,next).findings.filter(f=>f.blocking)).toEqual([]);
  }
});

test('목표에 못 미치는 경우 필요한 분량·적용 상한·부족분을 함께 안내한다',()=>{
  const {member,plan,request}=example();
  request.targetMinutes=19;
  expect(aerobicConfirmation(member,plan,request)).toBeUndefined();
  expect(proposeAlternatives(member,plan,{...request,aerobicConfirmationKey:'임의'})).toEqual([]);
  const why=alternativeObstacle(member,plan,request);
  for (const part of ['걷기 11분 30초','유산소 상한 11분','회차 18분 30초','30초 부족']) expect(why).toContain(part);
  expect(alternativeObstacle(member,plan,{...request,targetMinutes:18.2})).toContain('12초 부족');
  expect(alternativeObstacle(member,plan,{...request,maxAddedAerobicMinutes:2})).toContain('최대 추가 시간 2분');
  member.minutes=17;
  expect(alternativeObstacle(member,plan,request)).toContain('회당 가능 시간 17분');
});

test('대조한 회차, 요청 문구, 회원 또는 진행 조건이 바뀌면 확인을 재사용하지 않는다',()=>{
  const {member,plan,request}=example();
  const consent={...request,aerobicConfirmationKey:aerobicConfirmation(member,plan,request)!.key};
  for (const patch of [{targetMinutes:17},{maxAddedAerobicMinutes:5},{sessionId:'s1'},{goal:'다른 목표'},{reason:'다른 사유'}]) {
    expect(proposeAlternatives(member,plan,{...consent,...patch})).toEqual([]);
  }
  expect(proposeAlternatives(member,structuredClone(plan),consent)).toEqual([]);
  expect(proposeAlternatives(structuredClone(member),plan,consent)).toEqual([]);
  member.health.value+=' 문진 내용 수정';
  expect(proposeAlternatives(member,plan,consent)).toEqual([]);
  consent.aerobicConfirmationKey=aerobicConfirmation(member,plan,request)!.key;
  plan.progression+=' 실제 수행 시간도 확인';
  expect(proposeAlternatives(member,plan,consent)).toEqual([]);
  expect(aerobicConfirmation(member,plan,request)?.key).not.toBe(consent.aerobicConfirmationKey);
});

test('명시적 제한, 미확인, 재활, 원문 지시를 초기 분량 확인으로 우회할 수 없다',()=>{
  const changes:Array<(a:ReturnType<typeof example>)=>void>=[
    ({member:m})=>m.health.status='unknown',
    ({member:m})=>m.health.status='conflict',
    ({member:m})=>m.restrictions.status='unknown',
    ({member:m})=>m.restrictions.value='첫 회차는 연장 금지',
    ({member:m})=>m.trainingProfile!.maxAerobicMinutes=null,
    ({member:m})=>m.trainingProfile!.aerobicCardId='cycle',
    ({member:m})=>m.trainingProfile!.startAerobicMinutes=8,
    ({member:m})=>m.activity+='\n유산소 증량 불가',
    ({member:m})=>m.information.value+='\n걷기 시간 유지',
    ({plan:p})=>p.goal='rehab',
    ({plan:p})=>p.origin='imported',
    ({plan:p})=>p.progression='확인 전에는 증량 금지',
    ({plan:p})=>p.progression='재확인 전 ８분 유지',
    ({plan:p})=>p.progression='미확인',
    ({plan:p})=>p.sessions[0].exercises[1].adjustment='480초에 마무리',
    ({plan:p})=>p.sessions[0].exercises[1].instructions='걷기를 늘리지 않는다.',
    ({plan:p})=>p.sessions[0].exercises[1].sourceQuote='수기 기록',
  ];
  for (const change of changes) {
    const input=example();
    change(input);
    const {member,plan,request}=input;
    expect(aerobicConfirmation(member,plan,request),String(change)).toBeUndefined();
    expect(proposeAlternatives(member,plan,{...request,aerobicConfirmationKey:'임의'})).toEqual([]);
  }
});

test('기본 진행 조건에서도 단위 없는 연장 금지와 오래된 확인 키를 보류한다',()=>{
  const {member,plan,request}=example();
  plan.progression=emptyPlan(member,plan.startDate).progression;
  plan.sessions[0].exercises[1]={...makeExercise('walk'),minutes:8};
  member.health.value='특이 제한사항 없음';
  expect(proposeAlternatives(member,plan,request)).toHaveLength(1);
  expect(proposeAlternatives(member,plan,{...request,aerobicConfirmationKey:'이전 요청'})).toEqual([]);
  for (const note of ['걷기 시간을 절대로 늘리면 안 됩니다.','보행량 고정','걷기 8분 유지','유산소 시간은 현행 유지','걷기 제외','걷기 중단','걷기 연장 금지','유산소 시간 고정','걷기를 늘리지 말 것','증량 불가']) {
    member.health.value='특이 제한사항 없음\n'+note;
    expect(proposeAlternatives(member,plan,request),note).toEqual([]);
  }
});


test('초기 분량 · 수행 이력은 허용량과 구분하고 현행 유지와 중단은 대조로 우회할 수 없다',()=>{
  const {member,plan,request}=example();
  member.activity='지난달 매일 10분씩 걸었다.';
  expect(aerobicConfirmation(member,plan,request)?.minutes).toBe(10.5);
  for (const note of ['이번 주는 더 늘리면 안 됩니다.','시간은 그대로','유산소 시간 연장 X','걷기 시간을 변경할 수 없음','걷기를 중단','걷기 시간을 그대로 둔다.','유산소 시간은 현행 유지']) {
    plan.progression=note;
    expect(aerobicConfirmation(member,plan,request),note).toBeUndefined();
  }
});

for (const width of [390,768,1440]) test(width+'px 진행 조건 대조 · 미달 사유, 허용 확인, 수정 후 재확인과 회원용 결과',async({page},info)=>{
  const {member,plan}=example();
  await page.setViewportSize({width,height:930});page.setDefaultTimeout(6000);
  await page.goto('/?studio=1');
  await page.evaluate(({member,plan})=>localStorage.setItem('exercise-plan-studio.workspace.v1',JSON.stringify({
    version:1,setup:{mode:'new',source:'',startDate:plan.startDate,weeks:1},member,plan,body:null,bodyRevision:0,finals:[],
  })),{member,plan});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await storageAction(page,'저장한 운동계획');
  await openAlternatives(page);
  await click('유산소 늘리기');
  const target=field('대안 목표 시간 (분 이하)');
  const reason=field('바꾸려는 이유');
  await target.fill('19');
  await field('최대 추가 유산소 시간 (분)').fill('4');
  await reason.fill('실내 이용 시간 변경');
  const goal=field('유지할 목표');
  await goal.fill('다른 회차의 운동과 시간을 그대로 유지하고 첫 회차 걷기만 늘리기');
  expect(await goal.evaluate(e=>e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1)).toBe(true);
  const results=page.locator('.alternative-results');
  await expect(results).toContainText('30초 부족');
  await results.screenshot({path:info.outputPath('short.png')});
  const consent=page.getByRole('checkbox',{name:/진행 조건을 대조/});
  await expect(consent).toHaveCount(0);
  await target.fill('18');
  await expect(consent).not.toBeChecked();
  await expect(page.locator('.alternative-card')).toHaveCount(0);
  await consent.check();
  await expect(results).toContainText('걷기 8분 → 10분 30초');
  await reason.fill('체육관 이용 시간 확인');
  await expect(consent).not.toBeChecked();
  await expect(page.locator('.alternative-card')).toHaveCount(0);
  await page.locator('.initial-comparison').screenshot({path:info.outputPath('confirm.png')});
  await consent.check();
  await expect(results).toContainText('목표 일치');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await click('적용하고 검토로 이동');
  await field('계획 확인자').fill('합성 확인자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const out=page.locator('.member-output');
  await expect(out).toContainText('10분 30초');await expect(out).not.toContainText('체육관 이용 시간 확인');
  if (width===390) {
    const file=page.waitForEvent('download');
    await click('PDF 파일 받기');
    const path=info.outputPath('duration.pdf');
    await (await file).saveAs(path);
    await checkPrintSource(page,path);
  }
});
