import { expect, test } from '@playwright/test';
import { blankMember, finalizePlan, generatePlan, proposeAlternatives, reviewPlan, type Member } from '../src/studio/model';

function setup() {
  const fact={status:'confirmed' as const,confirmedAt:'2026-12-10',source:'합성 면담',value:'환경 확인'};
  const member:Member={...blankMember(),age:41,goal:'strength',daysPerWeek:2,minutes:40,
    information:fact,health:{...fact,value:'머신 체스트 프레스 금지'},
    restrictions:{...fact,value:'',status:'not_applicable'},experience:'수행 확인',activity:'일상 보행',
    equipment:['맨몸','의자','체스트 프레스 머신'],
    trainingProfile:{familiarResistanceIds:['wall-push','machine-chest-press'],aerobicCardId:null,
      maxResistanceSets:null,maxAerobicMinutes:null}};
  const plan=generatePlan(member,'2026-12-14',1);
  const session=plan.sessions[0];
  const wall=session.exercises.find(e=>e.cardId==='wall-push')!;
  return {member,plan,session,wall};
}

test('회원용 계획서의 다른 항목에 들어간 금지 운동 실행 지시도 대안·확정 전에 대조한다',()=>{
  const move={scope:'week' as const,week:0,goal:'간격 유지',reason:'휴무',targetFirstDate:'2026-12-15'};
  for(const field of ['adjustment','purpose','intensity','load','title','progression'] as const) {
    const {member,plan,session,wall}=setup();
    expect(proposeAlternatives(member,plan,move).length).toBeGreaterThan(0);
    const direction='다음 회차에 머신 체스트 프레스를 하세요';
    if(field==='title')session.title=direction;
    else if(field==='progression')plan.progression=direction;
    else wall[field]=direction;
    const review=reviewPlan(member,plan);
    const issue=review.findings.find(f=>f.blocking && f.detail.includes(direction));
    expect(issue?.detail,field).toContain(member.health.value);
    if(field==='progression')expect(issue?.planField).toBe('period');
    else if(field==='title')expect(issue?.sessionId).toBe(session.id);
    else expect(issue?.exerciseId).toBe(wall.id);
    expect(proposeAlternatives(member,plan,move),field).toEqual([]);
    expect(()=>finalizePlan(member,plan,{...review,findings:[]},'합성'),field).toThrow(/충돌/);
  }
});

test('별도 금지 안내와 과거 기록은 보존하고 뒤따르는 실행 지시를 놓치지 않는다',()=>{
  const {member,plan,wall}=setup();
  wall.adjustment='머신 체스트 프레스는 하지 마세요. 지난주 체스트 프레스 2세트 수행 기록. 체스트 프레스 대신 벽 밀기를 하세요.';
  plan.progression='머신 체스트 프레스 가능 여부를 확인하세요.';
  finalizePlan(member,plan,reviewPlan(member,plan),'합성');
  for(const order of ['체스트 프레스 2세트','체스트 프레스를 해 주세요, 통증 시 중단하세요']) {
    wall.adjustment='지금은 머신 체스트 프레스 보류. 다음 회차에 '+order;
    expect(()=>finalizePlan(member,plan,reviewPlan(member,plan),'합성'),order).toThrow(/충돌/);
  }
});

test('운동량 뒤의 중단·확인 조건과 다른 동작을 지시하는 보류 문장을 구분한다',()=>{
  const {member,plan,wall}=setup();
  for(const direction of [
    '머신 체스트 프레스 2세트 후 통증 시 중단','머신 체스트 프레스 10회 후 이상 여부 확인',
    '머신 체스트 프레스로 교체하세요','머신 체스트 프레스를 실시하십시오',
    '벽 밀기는 보류하고 머신 체스트 프레스를 하세요',
  ]) {
    wall.adjustment=direction;
    const review=reviewPlan(member,plan);
    expect(review.findings.some(f=>f.blocking && f.exerciseId===wall.id && f.detail.includes(member.health.value)),direction).toBe(true);
    expect(()=>finalizePlan(member,plan,review,'합성'),direction).toThrow(/충돌/);
  }
  for(const notice of [
    '머신 체스트 프레스는 보류하고 벽 밀기를 하세요','머신 체스트 프레스는 금지하고 벽 밀기를 실시하십시오',
    '지난주 머신 체스트 프레스 2세트 후 통증 시 중단','머신 체스트 프레스 10회 가능 여부를 확인하세요',
  ]) {
    wall.adjustment=notice;
    expect(()=>finalizePlan(member,plan,reviewPlan(member,plan),'합성'),notice).not.toThrow();
  }
});
