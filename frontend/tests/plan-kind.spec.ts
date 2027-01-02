import {expect,test} from '@playwright/test';
import {blankMember, editPlan, generatePlan, makeExercise, proposeAlternatives, reviewPlan, sessionTimingReady, type Member} from '../src/studio/model';
import {matchesAerobicScope} from '../src/studio/aerobicNotes';
import {applyExercisePatch} from '../src/studio/exerciseEdit';

const date='2026-12-14';
const fact={status:'confirmed' as const,value:'합성 확인',confirmedAt:date,source:'합성 면담'};
const m:Member={...blankMember(),age:32,goal:'strength',experience:'맨몸 스쿼트 경험',activity:'주간 저항운동',
  equipment:['맨몸','자전거'],daysPerWeek:2,minutes:40,information:fact,health:fact,
  restrictions:{...fact,status:'not_applicable',value:''},trainingProfile:{
    aerobicCardId:'walk',startAerobicMinutes:6,maxAerobicMinutes:6,maxResistanceSets:2,familiarResistanceIds:[]}};
const plan=()=>generatePlan(m,date,1);
test('종류 변경으로 걷기·자전거 시간이 누락되면 시간과 대안 생성을 보류한다',()=>{
  for(const [cardId,name] of [['walk','걷기'],['custom','걷기'],['custom','실내 산책'],['custom','고정식자전거'],['cycle','고정식 자전거']]){
    const p=plan(),s=p.sessions[0],walk=s.exercises.find(e=>e.cardId==='walk')!;
    const changed=editPlan(p,d=>applyExercisePatch(d,s.id,walk.id,{cardId,name,kind:'mobility',minutes:15}));
    const review=reviewPlan(m,changed);
    expect(review.findings.some(f=>f.exerciseId===walk.id&&f.blocking&&f.title.includes('종류')),name).toBe(true);
    expect(sessionTimingReady(changed.sessions[0])).toBe(false);
    expect(proposeAlternatives(m,changed,{scope:'week',week:0,reason:'일정 변경',goal:'휴식 유지',targetFirstDate:'2026-12-15'})).toEqual([]);
    expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  }
});
test('카드의 운동 종류가 바뀌어도 세트 상한을 우회할 수 없고 별도 가동성 운동은 유지한다',()=>{
  const p=plan(),s=p.sessions[0];
  const row=makeExercise('squat');
  Object.assign(row,{sets:4,kind:'mobility',minutes:3});
  s.exercises=[row];
  expect(reviewPlan(m,p).findings.some(f=>f.blocking)).toBe(true);
  Object.assign(row,{cardId:'custom',name:'손목 풀기',sets:null,reps:null,restSeconds:0});
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
});

test('산책은 걷기 제한에 포함하고 미니 루프 옆걸음은 구분한다',()=>{
  expect(matchesAerobicScope('walk',{...makeExercise('walk'),cardId:'custom',name:'실내 산책'})).toBe(true);
  expect(matchesAerobicScope('walk',makeExercise('loop-steps'))).toBe(false);
});

test('강도만 편집한 계획도 현재 척도 밖의 목표값을 보류한다',()=>{
  const p=plan();
  for (const value of ['Borg RPE 6~20 중 13','C.R.10 13','13/20 (6~20)','13점 (6~20)','자체 노력도 11','노력도 0〜10 중 12','CR10 12','RPE 0~10 중 11','RPE 6~20 중 4','RPE 0~10']){
    const q=editPlan(p,d=>{d.sessions[0].exercises[0].intensity=value;});
    const check=reviewPlan(m,q);
    const issue=check.findings.find(f=>f.blocking&&f.title.includes('강도 척도'));
    expect(issue,value).toBeDefined();
    if(value.startsWith('Borg'))expect(issue?.detail).toContain('운동 강도의 기준을 다시 확인하세요');
  }
});
