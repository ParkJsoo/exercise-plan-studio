import { openAlternatives } from './editorTools';
import { openMemberSections } from './memberSections';
import { expect, test } from '@playwright/test';
import { alternativeObstacle, blankMember, emptyPlan, generatePlan, makeExercise, proposeAlternatives, type Member } from '../src/studio/model';

const fact={status:'confirmed' as const,confirmedAt:'2026-12-14',source:'합성 확인',value:'실내 운동 가능'};
const member:Member={...blankMember(),goal:'strength',age:38,daysPerWeek:2,minutes:30,equipment:['맨몸','의자'],
  experience:'의자 운동 경험',activity:'주 2회 운동',information:fact,health:fact,
  restrictions:{...fact,status:'not_applicable',value:''}};
const profile={aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:1,familiarResistanceIds:['chair-squat','wall-push']};
const day='2026-12-14';
const base={goal:'동작 목적 유지',reason:'일정 조정'};

test('주간 이동이 불가능한 경우에는 요일이 모두 배정된 사실을 알린다',()=>{
  const m={...member,availableWeekdays:[1,4]};
  const plan=generatePlan(m,day,1);
  const req={...base,scope:'week' as const,week:0};
  expect(proposeAlternatives(m,plan,req)).toEqual([]);
  expect(alternativeObstacle(m,plan,req)).toContain('가능한 요일을 모두 사용');
});

test('확인 목록에 같은 목적의 교체 후보가 없을 때만 그 사유를 표시한다',()=>{
  const m={...member,trainingProfile:{...profile,familiarOnly:true}};
  const plan=generatePlan(m,day,1);
  const s=plan.sessions[0];
  const req={...base,scope:'exercise' as const,sessionId:s.id,exerciseId:s.exercises.find(e=>e.cardId==='chair-squat')!.id};
  expect(proposeAlternatives(m,plan,req)).toEqual([]);
  const why=alternativeObstacle(m,plan,req);
  expect(why).toContain('수행 확인 목록');
  expect(why).toContain('하체 밀기');
  expect(why).not.toContain('등록되지 않은 장비');
  expect(alternativeObstacle({...m,information:{...fact,status:'unknown'}},plan,req)).toContain('기본 정보');
  m.trainingProfile.familiarResistanceIds=[...profile.familiarResistanceIds,'squat'];
  expect(proposeAlternatives(m,plan,req).map(a=>a.title)).toEqual(['의자 앉았다 일어나기 → 맨몸 스쿼트']);
});

test('종목 교체에서 날짜별 제외와 미등록 장비를 구분하고 지정 장비 밖의 사유를 섞지 않는다',()=>{
  const m:Member={...member,equipment:['맨몸','레그 프레스 머신'],
    exerciseChoices:[{kind:'exclude',cardId:'machine-leg-press',from:day,to:day}]};
  const plan=generatePlan(m,day,1);
  const s=plan.sessions[0];
  const req={...base,scope:'exercise' as const,sessionId:s.id,exerciseId:s.exercises.find(e=>e.cardId==='squat')!.id};
  expect(proposeAlternatives(m,plan,req)).toEqual([]);
  const why=alternativeObstacle(m,plan,req);
  expect(why).toContain('회원 제외 요청 ('+day);
  expect(why).toContain('등록되지 않은 장비 · 의자');
  expect(why).toContain('케틀벨 고블릿 스쿼트 · 장소별 장비');
  const single=alternativeObstacle(m,plan,{...req,targetEquipment:'레그 프레스 머신'});
  expect(single).toContain('머신 레그 프레스');
  expect(single).not.toContain('의자');
  const available={...m,equipment:[...m.equipment,'의자']};
  expect(proposeAlternatives(available,plan,req).map(a=>a.title)).toEqual(['맨몸 스쿼트 → 의자 앉았다 일어나기']);
});

test('직접 입력 운동의 목적이 비어 있으면 확인 목록을 판단하기 전에 입력을 요청한다',()=>{
  const m={...member,trainingProfile:{...profile,familiarOnly:true}};
  const plan=emptyPlan(m,day,1);
  const custom=makeExercise('custom');
  plan.sessions.push({id:'s',date:day,title:'수기 운동',exercises:[custom]});
  const req={...base,scope:'exercise' as const,sessionId:'s',exerciseId:custom.id};
  expect(proposeAlternatives(m,plan,req)).toEqual([]);
  expect(alternativeObstacle(m,plan,req)).toContain('운동 목적을 먼저 입력');
});

test('등록된 밴드에 고정점이 없으면 미등록과 구분한다',()=>{
  const m={...member,equipment:['밴드','덤벨'],tools:{bandGrade:'A 약',bandAnchor:'없음'}};
  const plan=emptyPlan(m,day,1);
  const row=makeExercise('dumbbell-row');
  plan.sessions.push({id:'s',date:day,title:'실내 운동',exercises:[row]});
  const req={...base,scope:'exercise' as const,sessionId:'s',exerciseId:row.id};
  for(const targetEquipment of [undefined,'밴드']){
    const request={...req,targetEquipment};
    expect(proposeAlternatives(m,plan,request)).toEqual([]);
    const why=alternativeObstacle(m,plan,request);
    expect(why).toContain('고정점이 없습니다');
    expect(why).not.toContain('등록되지 않은 장비 · 밴드');
  }
  m.tools.bandAnchor='전용 고정점';
  expect(proposeAlternatives(m,plan,req).map(a=>a.title)).toEqual(['덤벨 로우 → 밴드 로우']);
});

for (const [goal,targetMinutes,over] of [['strength',7,54],['hypertrophy',8,30]] as const)
  test(goal+' 단축에서 모든 운동이 한 세트이고 유산소가 없으면 줄일 수 없는 이유와 초과 시간을 알려 준다',()=>{
    const m={...member,goal,trainingProfile:profile};
    const plan=generatePlan(m,day,1);
    const s=plan.sessions[0];
    const req={...base,scope:'session' as const,sessionId:s.id,targetMinutes};
    expect(proposeAlternatives(m,plan,req)).toEqual([]);
    const why=alternativeObstacle(m,plan,req);
    expect(why).toContain('모두 1세트이고 유산소 운동이 없어');
    expect(why).toContain('목표 '+targetMinutes+'분보다 '+over+'초');
    expect(alternativeObstacle(m,plan,{...req,minAerobicMinutes:1})).toContain('유지할 최소');
    s.exercises.find(e=>e.kind==='resistance')!.sets=2;
    expect(alternativeObstacle(m,plan,req)).not.toContain('모두 1세트');
    expect(proposeAlternatives(m,plan,{...req,targetMinutes:targetMinutes+1})).toHaveLength(1);
  });

for(const width of [390,820,1320]) test(width+'px 후보가 없는 운동과 회차의 사유를 바꿔 확인한다',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await page.clock.setFixedTime(new Date('2026-12-14T02:10:00Z'));
  await page.goto('/?studio=1');
  const touch=width<1000 && await page.evaluate(()=>navigator.maxTouchPoints>0);
  const click=(name:string)=>page.getByRole('button',{name,exact:true})[touch?'tap':'click']();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.getByRole('button',{name:/새 운동계획 만들기/}).click();
  await field('실제 나이').fill('38');await click('2회');await click('30분');
  await field('우선 목표 / 케이스').selectOption('strength');
  await openMemberSections(page,'training');
  await field('의자').check();
  await page.locator('.resistance-settings summary').click();
  for(const name of ['확인한 저항운동만 사용','의자 앉았다 일어나기','벽 밀기'])await field(name).check();
  await field('확인한 운동당 세트 상한 (선택)').fill('1');
  await openMemberSections(page,'check');
  await click('오늘 회원 면담 · 2026-12-14');
  await field('내용 · 기본 정보·환경').fill(fact.value);
  await field('확인 상태 · 기본 정보·환경').selectOption('confirmed');
  if(!await field('계획 시작일').isVisible())await click('계획 준비');
  await field('계획 시작일').fill(day);await click('운동계획 초안 만들기');
  const squat=page.locator('.exercise-card').filter({hasText:'의자 앉았다 일어나기'});
  await squat.locator('summary').click();await click('운동 대안 비교');await click('동작 선호 변경');
  const results=page.locator('.alternative-results');
  await expect(results).toContainText('수행 확인 목록에서 이번 회차의 ‘하체 밀기’');
  await results.screenshot({path:info.outputPath('exercise.png')});
  await openAlternatives(page);
  await click('세션 대안');await click('운동 시간 부족');
  await expect(results).toContainText('모두 1세트이고 유산소 운동이 없어');
  await expect(results).not.toContainText('하체 밀기');
  await results.screenshot({path:info.outputPath('short.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
