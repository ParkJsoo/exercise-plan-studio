import { openAlternatives } from './editorTools';
import { openMemberSections } from './memberSections';
import { expect, test } from '@playwright/test';
import { alternativeObstacle, compareAlternatives, applyAlternative, blankMember, editPlan, finalizePlan, generatePlan, proposeAlternatives,
  restorePlan, reviewPlan, type Member, type Plan } from '../src/studio/model';
import { checkPrintSource } from './printComparison';
import { stock } from '../src/studio/inventory';

const fact={status:'confirmed' as const,confirmedAt:'2026-12-14',source:'합성 기록',value:'실내 운동 확인'};
const member:Member={...blankMember(),age:35,daysPerWeek:2,minutes:30,equipment:['맨몸'],availableWeekdays:[1,4,5],
  experience:'맨몸 운동 경험',activity:'출퇴근 걷기',information:fact,health:fact,
  restrictions:{...fact,status:'not_applicable',value:''}};
const request={scope:'week' as const,week:0,reason:'일정 변경',goal:'분량 유지'};
const adjust={...request,objective:'redistribute_week' as const};
const dates=(p:Plan)=>p.sessions.map(s=>s.date).sort();

test('간격 조정은 별도 선택이며 지정한 첫날과 순서, 변경 범위, 새 검토를 지킨다',()=>{
  const p=generatePlan(member,'2026-12-28',2);
  p.sessions.reverse();
  expect(dates(p)).toEqual(['2026-12-28','2026-12-31','2027-01-04','2027-01-07']);
  expect(proposeAlternatives(member,p,request)).toEqual([]);
  const rigid={...request,objective:'reschedule_week' as const,targetFirstDate:'2026-12-28'};
  const result=compareAlternatives(member,p,rigid,7,'순서 유지');
  expect(result.options).toEqual([]);
  expect(result.spacing?.request).toEqual({...rigid,objective:'redistribute_week',goal:'순서 유지'});
  expect(result.spacing?.options).toHaveLength(1);
  expect(compareAlternatives(member,p,rigid,7).spacing).toBeUndefined();
  expect(compareAlternatives(member,p,{...rigid,targetFirstDate:'2026-12-29'},7,'순서 유지').spacing).toBeUndefined();
  expect(compareAlternatives(member,{...p,sourceConfirmed:false},rigid,7,'순서 유지').spacing).toBeUndefined();
  expect(compareAlternatives(member,{...p,goal:'rehab'},rigid,7,'순서 유지').spacing).toBeUndefined();
  expect(()=>applyAlternative(member,p,result.spacing!.options[0],8)).toThrow();
  for (const targetFirstDate of ['2026-12-29','2026-12-31','2027-01-04','invalid'])
    expect(proposeAlternatives(member,p,{...adjust,targetFirstDate})).toEqual([]);
  const options=proposeAlternatives(member,p,{...adjust,targetFirstDate:p.sessions[3].date});
  expect(options).toHaveLength(1);
  const [option]=options;
  expect(option.preserved).not.toContain('간격');
  expect(option.changed).toContain('날짜 간격 3일 → 4일');
  expect(option.changed).toContain('날짜 간격 4일 → 3일');
  const q=applyAlternative(member,p,option);
  expect(q.sessions).toEqual(p.sessions.map(s=>s.date==='2026-12-31'?{...s,date:'2027-01-01'}:s));
  expect(()=>finalizePlan(member,q,reviewPlan(member,p),'합성')).toThrow();
  expect(finalizePlan(member,q,reviewPlan(member,q),'합성').plan).toEqual(q);
  expect(()=>applyAlternative(member,q,option)).toThrow();
  expect(()=>applyAlternative({...member,availableWeekdays:[1,4]},p,option)).toThrow();
  expect(restorePlan(q,p).sessions).toEqual(p.sessions);
  expect(proposeAlternatives(member,{...p,origin:'imported'},adjust)[0].plan.sourceConfirmed).toBe(false);
});

test('가져온 계획에서 이동할 요일의 분량 지시를 먼저 검사하고 원문 재확인을 요구한다',()=>{
  const p=generatePlan(member,'2026-12-14',1);
  p.origin='imported';
  p.progression='금요일 걷기 5분 유지';
  expect(reviewPlan(member,p).findings.filter(f=>f.blocking)).toEqual([]);
  expect(proposeAlternatives(member,p,adjust)).toEqual([]);
  const allDays={...member,availableWeekdays:[1,2,4,5]};
  expect(proposeAlternatives(allDays,p,{...request,targetFirstDate:'2026-12-15'})).toEqual([]);
  p.progression='금요일 걷기 17분 유지';
  const [choice]=proposeAlternatives(member,p,adjust);
  const next=applyAlternative(member,p,choice);
  expect(next.sourceConfirmed).toBe(false);
  expect(proposeAlternatives(member,next,adjust)).toEqual([]);
  expect(p.sourceConfirmed).toBe(true);
});

test('다른 주의 실제 날짜와 새로 연속되는 조합은 양쪽 모두 제외한다',()=>{
  const p=generatePlan(member,'2026-12-14',3);
  const m={...member,availableWeekdays:[1,2,4,7]};
  // Tuesday/Thursday is the only remaining pair after excluding Sunday before Monday.
  const opts=(plan:Plan)=>proposeAlternatives(m,plan,{...adjust,week:1}).map(o=>dates(o.plan).slice(2,4));
  expect(opts(p)).toEqual([['2026-12-22','2026-12-24']]);
  const earlier=editPlan(p,q=>{q.sessions[2].date='2026-12-22';q.sessions[1].date='2026-12-20'});
  expect(opts(earlier)).toEqual([]);
  expect(proposeAlternatives(m,p,{...adjust,week:2}).some(o=>dates(o.plan).at(-1)==='2027-01-03')).toBe(true);
});

test('요일 미확인·중복 날짜·재활·장비 기한·제외일·고정 날짜 지시를 넘지 않는다',()=>{
  const p=generatePlan(member,'2026-12-14',1);
  for (const availableWeekdays of [undefined,[],[1,1,4,5],[1,4]])
    expect(proposeAlternatives({...member,availableWeekdays},p,adjust)).toEqual([]);
  expect(alternativeObstacle({...member,availableWeekdays:[1,4]},p,adjust)).toContain('모두 사용');
  expect(proposeAlternatives(member,{...p,goal:'rehab'},adjust)).toEqual([]);
  expect(proposeAlternatives(member,{...p,sessions:[p.sessions[0],p.sessions[0]]},adjust)).toEqual([]);
  const friday='2026-12-18';
  const excluded:Member={...member,exerciseChoices:[{cardId:'walk',kind:'exclude',from:friday,to:friday}]};
  expect(proposeAlternatives(excluded,p,adjust)).toEqual([]);
  expect(compareAlternatives(excluded,p,{...request,objective:'reschedule_week'},0,'순서 유지').spacing).toBeUndefined();
  const fixed=editPlan(p,q=>{q.sessions[1].title='2026-12-17 걷기 실시'});
  expect(proposeAlternatives(member,fixed,adjust)).toEqual([]);
  const chair={...stock('의자'),access:'received' as const,start:p.startDate,end:'2026-12-17'};
  const home:Member={...member,inventory:{weekly:['home'],places:[{id:'home',name:'집',complete:true,items:[chair]}]},
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['chair-squat'],aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null}};
  const plan=generatePlan(home,p.startDate,1);
  expect(proposeAlternatives(home,plan,adjust)).toEqual([]);
  chair.end=friday;
  expect(proposeAlternatives(home,plan,adjust)).toHaveLength(1);
});

for (const width of [390,820,1320]) test(width+'px 주간 간격 조정 · 두 번째 회차만 옮겨 재검토하고 확정한다',async({page,browserName},info)=>{
  await page.setViewportSize({width,height:1060});
  await page.clock.setFixedTime(new Date('2026-12-14T02:10:00Z'));
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const touch=width<1000 && await page.evaluate(()=>navigator.maxTouchPoints>0);
  const click=(name:string)=>touch?button(name).tap():button(name).click();
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  await page.goto('/?studio=1');
  await page.getByRole('button',{name:/새 운동계획 만들기/}).click();
  await field('실제 나이').fill('35');await click('2회');await click('30분');
  await page.getByText('운동 가능 요일 · 미지정',{exact:true}).click();
  for(const day of ['월','목','금'])await click(day+'요일 가능');
  await openMemberSections(page,'training');
  await field('운동 경험·수행 가능한 동작').fill(member.experience);
  await field('현재 활동·확인한 기능').fill(member.activity);
  await page.getByRole('checkbox',{name:'맨몸',exact:true}).check();
  await openMemberSections(page,'check');
  await click('오늘 회원 면담 · 2026-12-14');
  for(const [label,value] of [['기본 정보·환경','실내 맨몸 운동 가능'],['현재 증상·건강 확인','현재 증상 없음'],['운동 제한','']]){
    await field('확인 상태 · '+label).selectOption(value?'confirmed':'not_applicable');
    if(value)await field('내용 · '+label).fill(value);
  }
  if(!await field('계획 시작일').isVisible())await click('계획 준비');
  await field('계획 시작일').fill('2026-12-28');await field('계획 기간 (주)').fill('2');
  await click('운동계획 초안 만들기');
  await openAlternatives(page);
  await click('주간 대안');await click('가능한 날짜 변경');
  const results=page.locator('.alternative-results');
  await expect(results).toContainText('회차 간격 조정');
  await expect(field('자동 대안 기준')).toHaveValue('reschedule_week');
  await expect(page.locator('.alternative-card')).toHaveCount(0);
  await results.evaluate(e=>e.scrollIntoView({block:'center'}));
  await results.screenshot({path:info.outputPath('spacing.png')});
  await field('옮길 첫 운동일').fill('2026-12-28');
  await click('회차 간격 조정안 보기');
  await expect(results).toBeFocused();
  await expect(field('자동 대안 기준')).toHaveValue('redistribute_week');
  await expect(field('옮길 첫 운동일')).toHaveValue('2026-12-28');
  await expect(field('바꾸려는 이유')).toHaveValue('가능한 날짜 변경');
  await expect(field('유지할 목표')).toHaveValue(/회차 순서와 운동 분량 유지/);
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await field('유지할 목표').fill('합성 직접 입력 목표');
  await field('자동 대안 기준').selectOption('reschedule_week');
  await expect(results).toContainText('현재 조건에서 후보가 없습니다');
  await expect(button('회차 간격 조정안 보기')).toHaveCount(0);
  await field('자동 대안 기준').selectOption('redistribute_week');
  await expect(field('유지할 목표')).toHaveValue('합성 직접 입력 목표');
  await field('옮길 첫 운동일').fill('2026-12-29');
  await expect(results).toContainText('이번 주의 운동 가능 요일');
  await click('후보가 없는 이유와 조정 방법 묻기');
  await click('일정은?');
  await expect(field('옮길 첫 운동일')).toHaveValue('2026-12-29');
  await click('첫 운동일 2026-12-28 · 다시 찾기');
  await expect(results).toBeFocused();
  await click('차이와 장단점 묻기');
  await click('무엇을 양보했나요?');
  await expect(results.getByRole('log')).toContainText('첫 운동일 조건 2026-12-29 → 2026-12-28');
  await click('차이와 장단점 묻기');
  await expect(field('옮길 첫 운동일')).toHaveValue('2026-12-28');
  await expect(field('유지할 목표')).toHaveValue('합성 직접 입력 목표');
  await expect(field('자동 대안 기준')).toHaveValue('redistribute_week');
  await click('대안 찾기');
  const card=page.locator('.alternative-card');
  await expect(card.locator('.impact-dates dt')).toHaveText(['1회차','2회차']);
  await expect(card.locator('.impact-same').first()).toContainText('2026-12-28 유지');
  await expect(card.locator('.impact-dates .impact-pair')).toContainText('2026-12-31 → 2027-01-01');
  await expect(card.locator('.impact-goals')).toContainText('합성 직접 입력 목표');
  await expect(card.locator('summary')).toHaveText(['옮기는 회차의 실행량','적용 전 주차별 분량과 문헌 비교']);
  await card.evaluate(el=>el.scrollIntoView({block:'center'}));
  await card.screenshot({path:info.outputPath('week.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await click('적용하고 검토로 이동');
  await expect(page.locator('.review-status')).toHaveText('현재 버전 검토 완료');
  await field('계획 확인자').fill('합성 상담자');
  await page.getByRole('checkbox',{name:/실행량·제한·부하/}).check();
  await click('회원용 계획 확정');
  const output=page.locator('.member-output');
  await expect(output).toContainText('2027-01-01');
  await expect(output).not.toContainText('2026-12-31');
  const [download]=await Promise.all([page.waitForEvent('download'),click('PDF 파일 받기')]);
  await download.saveAs(info.outputPath('plan.pdf'));
  if (browserName==='chromium') await checkPrintSource(page,info.outputPath('plan.pdf'));
});
