import {expect,test} from '@playwright/test';
import {blankMember,editPlan,finalizePlan,generatePlan,proposeAlternatives,reviewPlan,type Member} from '../src/studio/model';

function example(){
  const fact={status:'confirmed' as const,value:'장소 확인',source:'합성 기록',confirmedAt:'2026-12-14'};
  const m:Member={...blankMember(),goal:'strength',age:40,experience:'맨몸 운동 시연',activity:'규칙적 운동',
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    equipment:['맨몸'],daysPerWeek:2,minutes:45,recentSessions:2,recentResistanceDays:2,recentWeekEnd:fact.confirmedAt,
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['squat'],maxResistanceSets:null,maxAerobicMinutes:null,aerobicCardId:null}};
  return {m,plan:generatePlan(m,fact.confirmedAt,3)};
}

test('별도 시작량이 없어도 주차별 고정 지시와 편집된 실행표가 다르면 확인한다',()=>{
  const {m,plan}=example();
  for(const origin of ['generated','manual','imported'] as const) for(const key of ['progression','title'] as const){
    const p=editPlan(plan,d=>{
      d.origin=origin;
      d.sourceConfirmed=true;
      if(origin==='imported')d.sourceText='맨몸 스쿼트 2세트';
      for(const s of d.sessions.slice(2))s.exercises.find(e=>e.cardId==='squat')!.sets=1;
    });
    function assign(value:string){
      if(key==='title')p.sessions[2].title=value;
      else p.progression=value;
    }
    for(const text of ['2주차부터 맨몸 스쿼트 2세트 유지',
      '2주차부터 맨몸 스쿼트는 2세트 (세트당 6회)로 진행하세요.',
      '2주차부터 맨몸 스쿼트는 2세트 (6회씩)로 진행하세요.','2주차부터 맨몸 스쿼트는 2세트를 유지하세요.',
      '맨몸 스쿼트 2세트 × 6회로 진행하세요.','2주차 맨몸 스쿼트는 세트당 10회를 수행하세요.']){
      assign(text);
      const r=reviewPlan(m,p);
      expect(r.findings.some(f=>f.blocking && f.detail.includes('맨몸 스쿼트') && f.sessionId===p.sessions[2].id),text).toBe(true);
      expect(()=>finalizePlan(m,p,{...r,findings:[]},'합성')).toThrow();
    }
    for(const text of ['1주차 맨몸 스쿼트는 2세트를 수행하세요.','2주차부터 맨몸 스쿼트 1세트 유지',
      '맨몸 스쿼트는 최대 2세트 이내로 진행하세요.','지난주 맨몸 스쿼트 2세트 유지',
      '맨몸 스쿼트 3세트를 수행한 뒤 통증이 있었습니다.','맨몸 스쿼트 3세트 실시 후 통증으로 중단했습니다.','맨몸 스쿼트 2세트 유지 여부를 확인하세요.',
      '맨몸 스쿼트 2세트를 수행할까요?','벽 밀기는 2세트를 수행하세요.','통증이 있으면 맨몸 스쿼트는 1세트만 하세요.']){
      assign(text);
      expect(reviewPlan(m,p).findings.filter(f=>f.blocking),text).toEqual([]);
    }
  }
});

test('저항운동을 단축할 때 고정 지시가 적용되는 주차만 보호한다',()=>{
  const {m,plan}=example();
  const options=(i:number)=>proposeAlternatives(m,plan,{scope:'session',sessionId:plan.sessions[i].id,
    reason:'이용 시간',goal:'시간 단축',keepVolume:'aerobic',targetMinutes:7});
  expect(options(2).length).toBeGreaterThan(0);
  plan.progression='2주차부터 맨몸 스쿼트 2세트 유지';
  expect(options(0).length).toBeGreaterThan(0);
  expect(options(2)).toEqual([]);
  expect(options(4)).toEqual([]);
  plan.progression='2주차 맨몸 스쿼트는 2세트 실시, 3주차 맨몸 스쿼트는 2세트 실시';
  expect(options(2)).toEqual([]);
  expect(options(4)).toEqual([]);
  plan.progression='2주차 맨몸 스쿼트는 2세트, 세트당 8회를 실시하세요.';
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking).map(f=>f.sessionId)).toEqual(plan.sessions.slice(2,4).map(s=>s.id));
});

test('첫 운동이 없는 다른 주에는 두 번째 운동 지시도 적용하지 않는다',()=>{
  const {m,plan}=example();
  plan.progression='2주차 힙 브리지 2세트, 맨몸 스쿼트 3세트';
  m.trainingProfile!.familiarResistanceIds.push('bridge');
  for(const s of plan.sessions.slice(2,4)) {
    const squat=s.exercises.find(e=>e.cardId==='squat')!;
    s.exercises.push({...squat,id:s.id+'-bridge',cardId:'bridge',name:'힙 브리지'});
    squat.sets=3;
  }
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toEqual([]);
});

test('다른 주의 짧은 운동명이 명시한 운동의 세트 지시를 가리지 않는다',()=>{
  const {m,plan}=example();
  plan.origin='manual';
  m.trainingProfile!.familiarOnly=false;
  for(const s of plan.sessions.slice(0,2)) {
    const short=s.exercises.find(e=>e.cardId==='squat')!;
    short.name='스쿼트';
    short.cardId='custom';
  }
  plan.progression='2주차 맨몸 스쿼트는 2세트 실시';
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toEqual([]);
  expect(proposeAlternatives(m,plan,{scope:'session',sessionId:plan.sessions[2].id,
    reason:'이용 시간',goal:'시간 단축',keepVolume:'aerobic',targetMinutes:7})).toEqual([]);
  const changed=editPlan(plan,p=>{p.sessions[2].exercises.find(e=>e.cardId==='squat')!.sets=1;});
  expect(()=>finalizePlan(m,changed,reviewPlan(m,changed),'합성')).toThrow(/충돌/);
});
