import { expect, test } from '@playwright/test';
import { createVisitAction, newVisit, reviewVisit, type VisitAction } from '../src/studio/visitModel';
import { discussionCandidate } from '../src/studio/visit/suggest';
import { actionCheck } from '../src/studio/visit/actionCheck';

function visit(...statuses:VisitAction['status'][]){
  const d=newVisit('2026-06-01');
  const fact={status:'confirmed' as const,source:'합성 면담',confirmedAt:d.date,value:'이동 확인'};
  Object.assign(d,{reason:'운동 시작',question:'어디에서 시작할까요?',place:'실내 복도',summary:'시작 방법 확인',
    nextCheck:'시간 확인',professional:'합성',teachBack:'질문 기회 제공'});
  Object.assign(d.member,{age:39,experience:'평지 보행 가능',activity:'평지 이동',minutes:7,
    equipment:['맨몸'],information:fact,health:{...fact,value:'현재 불편 없음'},
    restrictions:{...fact,status:'not_applicable',value:''}});
  d.actions=statuses.map((status,i)=>({...discussionCandidate(d,'walk'),status,
    when:i?'목요일 점심 식사 후':'월·목 점심 뒤',minutes:4,amount:'총 4분',rest:'없음',
    fieldCheck:status==='selected'?'현장 확인':'',holdReason:status==='held'?'대조 필요':''}));
  return d;
}

test('후보는 하나씩만 더해 계산하고 선택·현장 확인과 기존 검토 결과를 바꾸지 않는다',()=>{
  const d=visit('selected','candidate','candidate','held','declined');
  d.actions.push({...createVisitAction('check'),minutes:80});
  const before=structuredClone(d);
  const review=reviewVisit(d);
  const comparison=actionCheck(d)!;
  expect(comparison.actual).toMatchObject({minutes:4,shortage:null,state:'neutral'});
  expect(comparison.previews).toHaveLength(2);
  for(const preview of comparison.previews){
    expect(preview).toMatchObject({minutes:8,shortage:1,state:'conflict'});
    expect(preview.details.join(' ')).toContain('후보 포함 합계 8분');
  }
  expect(d).toEqual(before);
  expect(reviewVisit(d).findings).toEqual(review.findings);
  expect(review.findings.some(f=>f.detail.includes('합계 8분'))).toBe(false);
  d.actions[1].status='selected';
  expect(actionCheck(d)!.actual).toMatchObject({minutes:8,shortage:1});
  expect(reviewVisit(d).findings.some(f=>f.detail.includes('선택 운동 합계 8분'))).toBe(true);
  d.actions[1].status='held';
  expect(actionCheck(d)!.actual?.minutes).toBe(4);
});

test('요일·시각·장소가 겹치는 경우에만 합산하며 같은 반복 운동을 주간 횟수로 곱하지 않는다',()=>{
  const d=visit('selected','selected','selected');
  d.actions[2].when='월요일 점심 뒤';
  expect(actionCheck(d)!.actual).toMatchObject({minutes:8,shortage:1});
  d.actions[2].where='야외 걷기 길';
  d.actions[1].when='매주 화요일 점심 뒤';
  expect(actionCheck(d)!.actual).toMatchObject({minutes:4,shortage:null});
  d.actions[1].when='2026-06-04 13:00';
  d.actions[0].when='목요일 오후 1시';
  expect(actionCheck(d)!.actual).toMatchObject({minutes:8,shortage:1});
  d.actions[1].when='';
  expect(actionCheck(d)!.actual).toMatchObject({minutes:null,state:'unknown'});
});

test('합의 전에도 상한과 실제 운동 시간 미확인, 휴식 없는 상한 초과를 구분한다',()=>{
  const d=visit('selected','candidate');
  d.member.minutes=9;
  d.member.trainingProfile={aerobicCardId:'walk',familiarResistanceIds:[],maxAerobicMinutes:6,maxResistanceSets:null};
  d.actions[1].rest='필요할 때 쉬기';
  const pending=actionCheck(d)!.previews[0];
  expect(pending).toMatchObject({state:'unknown',shortage:null});
  expect(pending.details.join(' ')).toContain('실제 운동 시간');
  d.actions[1].rest='없음';
  const over=actionCheck(d)!.previews[0];
  expect(over).toMatchObject({state:'conflict',shortage:null});
  expect(over.details.join(' ')).toContain('회당 유산소 상한 6분');
  d.member.trainingProfile.maxAerobicMinutes=null;
  d.preference='걷기 최대 7분';
  expect(actionCheck(d)!.previews[0].details.join(' ')).toContain('걷기 합계 8분');
});

test('미기입·비정상 시간을 0분으로 세지 않고 보류·미선택·비운동만 남으면 표시를 없앤다',()=>{
  const d=visit('candidate','held','declined');
  d.actions.push(createVisitAction('check'));
  d.member.minutes=null;
  d.actions[0].amount='';
  for(const value of [null,0,-1,NaN,Infinity]){
    d.actions[0].minutes=value;
    expect(actionCheck(d)!.previews[0]).toMatchObject({minutes:null,shortage:null,state:'unknown'});
  }
  d.actions[0].minutes=4;
  expect(actionCheck(d)!.summary).toContain('가능 시간 미확인');
  d.actions[0].status='held';
  expect(actionCheck(d)).toBeNull();
});

test('현재 제한과 수행 제외·인계·실행량 불일치가 바뀌면 직전 대조를 재사용하지 않는다',()=>{
  const d=visit('candidate');
  expect(actionCheck(d)!.state).toBe('neutral');
  d.member.restrictions.status='unknown';
  expect(actionCheck(d)!.state).toBe('unknown');
  d.member.restrictions.status='conflict';
  expect(actionCheck(d)!.state).toBe('conflict');
  d.member.restrictions.status='not_applicable';
  d.member.exerciseChoices=[{cardId:'walk',kind:'exclude',from:'',to:''}];
  expect(actionCheck(d)!.state).toBe('conflict');
  d.member.exerciseChoices=[];
  d.handoff.active=true;
  expect(actionCheck(d)!.state).toBe('conflict');
  d.handoff.active=false;
  d.actions[0].amount='총 5분';
  expect(actionCheck(d)!.state).toBe('conflict');
  d.actions[0].amount='총 4분';
  expect(actionCheck(d)!.state).toBe('neutral');
});

test('좌우 운동은 반복·전환·휴식·보조 시간을 기존 검토와 같이 초 단위로 센다',()=>{
  const d=visit('selected');
  d.member.minutes=2;
  const action=d.actions[0];
  Object.assign(action,{title:'벤치 지지 한 팔 덤벨 로우',cardId:'bench-row',equipment:'덤벨',amount:'',rest:'',minutes:null,
    method:'반대편 지지 후 당기기',purpose:'상체 당기기',
    sideDose:{mode:'leftFirst',left:{sets:2,reps:8,hold:1},right:{sets:1,reps:6,hold:0},motion:2,rest:15,transition:40,assistance:5}});
  expect(actionCheck(d)!.actual).toMatchObject({minutes:2,shortage:null});
  action.sideDose!.assistance=6;
  expect(actionCheck(d)!.summary).toContain('1초 부족');
  expect(reviewVisit(d).findings.some(f=>f.detail.includes('가능한 시간을 넘습니다'))).toBe(true);
  action.sideDose!.transition=undefined;
  expect(actionCheck(d)!.actual?.minutes).toBeNull();
});
