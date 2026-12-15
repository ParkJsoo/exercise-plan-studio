import { test,expect } from '@playwright/test';
import { newVisit,editVisit,reviewVisit,finalizeVisit,suggestVisitActions,proposeVisitAlternatives,visitReviewCurrent } from '../src/studio/visitModel';
import { readVisit } from '../src/studio/visitStorage';

function atWork(){
  const d=newVisit('2026-12-12');
  const fact={status:'confirmed' as const,value:'면담 대조',source:'합성 면담',confirmedAt:d.date};
  Object.assign(d,{reason:'출근일 짧은 움직임',question:'점심 후 실내에서 8분 이내로 걸을까요?',place:'연구동 복도',
    preference:'실내 복도',summary:'복도 혼잡 여부와 시작 방법을 설명함',teachBack:'방문자가 대체 시간을 설명함',
    professional:'합성 확인자',nextCheck:'복도 이용 가능 여부를 확인합니다.'});
  Object.assign(d.member,{age:36,activity:'퇴근길 평지 걷기',experience:'보행 확인',minutes:8,equipment:['맨몸'],
    health:{...fact},information:{...fact},restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{familiarResistanceIds:[],aerobicCardId:'walk',maxAerobicMinutes:8,maxResistanceSets:null}});
  const walk=suggestVisitActions(d).find(a=>a.cardId==='walk')!;
  d.actions=[{...walk,status:'selected',minutes:8,amount:'휴식 포함 총 8분 이내',when:'평일 점심 뒤',fieldCheck:'합성 보행 확인'}];
  return d;
}

test('상담 중 금지 기록을 추가하면 선택·현장 확인을 풀고 재선택·단축·확정도 차단한다',()=>{
  for (const value of ['모든 운동 금지','걷지 말 것','걷기는 당분간 금물','걷기 이번 달까지 쉬기','보행 허가가 아직 나지 않았습니다','아직 산책을 허락받지 못한 상황입니다']){
    const d=atWork();
    const old=reviewVisit(d);
    const previous=finalizeVisit(d,old);
    const edited=editVisit(d,v=>{v.member.health.value=value;});
    expect(edited.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
    expect(visitReviewCurrent(old,edited)).toBe(false);
    const excluded=reviewVisit(edited);
    expect(excluded.findings.some(f=>!f.blocking && f.actionId===edited.actions[0].id && f.detail.includes(value)),value).toBe(true);
    expect(finalizeVisit(edited,excluded)).toMatchObject({kind:'explanation',selected:[]});
    expect(suggestVisitActions(edited).some(a=>a.cardId==='walk')).toBe(false);
    expect(proposeVisitAlternatives(edited,edited.actions[0].id,{objective:'time',targetMinutes:4})).toEqual([]);
    const selected=editVisit(edited,v=>{Object.assign(v.actions[0],{status:'selected',fieldCheck:'합성 재선택'});});
    const review=reviewVisit(selected);
    expect(review.findings.some(f=>f.blocking && f.actionId===selected.actions[0].id)).toBe(true);
    expect(()=>finalizeVisit(selected,review)).toThrow();
    const held=editVisit(selected,v=>{Object.assign(v.actions[0],{status:'held',holdReason:'담당자에게 제한 범위 확인'});});
    expect(finalizeVisit(held,reviewVisit(held))).toMatchObject({kind:'explanation',selected:[]});
    expect(previous.selected[0].minutes).toBe(8);
  }
});

test('제한 상태 변경 시 비운동 행동은 유지하고 행정 정보 수정은 운동 선택에 영향을 주지 않는다',()=>{
  const d=atWork();
  d.actions.push({...suggestVisitActions(d).find(a=>a.kind==='check')!,status:'selected'});
  const renamed=editVisit(d,v=>{v.organization='합성 기관';v.summary='오늘의 요점을 다시 정리함';});
  expect(renamed.actions).toEqual(d.actions);
  const revised=editVisit(renamed,v=>{v.member.restrictions.status='unknown';});
  expect(revised.actions.map(a=>a.status)).toEqual(['candidate','selected']);
  expect(finalizeVisit(revised,reviewVisit(revised)).selected.map(a=>a.kind)).toEqual(['check']);
});

test('상담 필수 내용과 설명 안내의 확인 사항을 임시 문구로 확정할 수 없다',()=>{
  const d=atWork();
  for(const key of ['professional','summary','reason','question','teachBack'] as const){
    const edited=editVisit(d,v=>{v[key]='미확인';});
    expect(()=>finalizeVisit(edited,reviewVisit(edited))).toThrow();
  }
  const noActions=editVisit(d,v=>{v.actions=[];v.nextCheck='보류';});
  expect(()=>finalizeVisit(noActions,reviewVisit(noActions))).toThrow();
  const explained=editVisit(noActions,v=>{v.nextCheck='담당자가 허용한 시간 확인';});
  expect(finalizeVisit(explained,reviewVisit(explained)).kind).toBe('explanation');
});

test('이전 상담 정책의 확정본을 복원하되 그 검토로 최신 상담을 확정할 수 없다',()=>{
  const d=atWork();
  const prior=structuredClone(finalizeVisit(d,reviewVisit(d)));
  prior.policyVersion=prior.review.policyVersion='single-visit-2026-12-13.20';
  prior.review.key=JSON.stringify({policy:prior.policyVersion,draft:prior.draft});
  const saved=JSON.stringify({version:1,draft:d,entries:[{final:prior,receipt:null}],handoffAt:null});
  const storage:Storage={getItem:()=>saved,length:1,key:()=>null,clear(){},setItem(){},removeItem(){}};
  const restored=readVisit(storage,d.id).value.entries[0].final;
  expect(restored.selected[0].minutes).toBe(8);
  expect(Object.isFrozen(restored)).toBe(true);
  expect(()=>finalizeVisit(d,restored.review)).toThrow();
});

test('금지 운동은 방법·대안에서 대조하고 같은 맨몸 장비의 다른 운동을 막지 않는다',()=>{
  const d=atWork();
  d.member.health.value='맨몸 스쿼트 금지';
  expect(finalizeVisit(d,reviewVisit(d)).kind).toBe('practice');
  for (const key of ['alternative','method'] as const) {
    const edited=editVisit(d,v=>{v.actions[0][key]='복도가 혼잡하면 스쿼트 10회 실행';});
    expect(reviewVisit(edited).findings.some(f=>f.blocking && f.detail.includes(key==='method'?'시작 방법':'대안') && f.detail.includes('스쿼트 10회 실행'))).toBe(true);
    const caution=editVisit(d,v=>{v.actions[0][key]='스쿼트는 하지 마세요. 걷기만 합니다.';});
    expect(reviewVisit(caution).findings.some(f=>f.blocking && f.detail.includes('금지'))).toBe(false);
  }
  d.member.health.value='근력 운동 금지';
  for(const title of ['기본 스쿼트','맨몸 스쿼트 10회','스쿼트']){
    const manual=editVisit(d,v=>{Object.assign(v.actions[0],{title,cardId:''});});
    expect(reviewVisit(manual).findings.some(f=>f.blocking && f.detail.includes('금지'))).toBe(true);
  }
});

test('직접 입력한 산책도 걷기 시간 상한과 대조한다',()=>{
  for(const [note,title] of [['걷기 최대 3분','실내 산책'],['산책 최대 3분','평지 보행']]){
    const d=atWork();
    d.member.health.value=note;
    Object.assign(d.actions[0],{cardId:'',title,method:'평지에서 이동합니다.',alternative:'여건이 안 되면 보류합니다.'});
    expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
    d.member.health.value=note.replace('3분','8분');
    expect(finalizeVisit(d,reviewVisit(d)).selected).toHaveLength(1);
  }
});

test('직접 편집한 행동의 RPE도 척도와 목표 범위를 대조한다',()=>{
  const d=atWork();
  for(const value of ['C.R.10 13','13점 (6~20)','자체 노력도 11','노력도 0〜10 중 12','CR10 12','Borg CR10 0~10 중 4','RPE 6~20 중 12','RPE 6~20 중 5','RPE 0~10','RPE 0~10 중 14']){
    d.actions[0].intensity=value;
    expect(()=>finalizeVisit(d,reviewVisit(d)),value).toThrow();
  }
  d.actions[0].intensity='대화를 이어 갈 수 있는 속도';
  expect(finalizeVisit(d,reviewVisit(d)).selected[0].intensity).toBe('대화를 이어 갈 수 있는 속도');
});
