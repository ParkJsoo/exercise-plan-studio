import { expect,test } from '@playwright/test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlanBasis } from '../src/studio/PlanBasis';
import { applyExercisePatch } from '../src/studio/exerciseEdit';
import { blankMember,editPlan,finalizePlan,generatePlan,makeExercise,proposeAlternatives,
  restorePlan,reviewIsCurrent,reviewPlan,type Member,type Plan } from '../src/studio/model';
import { doseOptions } from '../src/studio/resistanceDose';
import { emptyResponse } from '../src/studio/trainingResponse';

const start='2026-12-14';
function member():Member {
  const fact={status:'confirmed' as const,source:'합성 면담',confirmedAt:start,value:'실내 운동 환경'};
  return {...blankMember(),age:36,goal:'strength',daysPerWeek:2,minutes:45,preferredDaysPerWeek:2,
    availableWeekdays:[1,4,7],experience:'동작 시연',activity:'주간 기록',recentWeekEnd:start,
    recentSessions:2,recentResistanceDays:2,equipment:['맨몸','의자','덤벨','레그 프레스 머신','체스트 프레스 머신'],
    information:fact,health:fact,restrictions:{...fact,value:'',status:'not_applicable'},
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['squat','chair-squat','bridge','wall-push'],
      aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
}

function agreement() {
  const m=member();
  const dose={sets:2,reps:8,restSeconds:120};
  m.trainingProfile!.resistanceRecords=[{cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,
    performedOn:'2026-12-12',source:'합성 기록',observed:dose,start:{...dose},
    response:{...emptyResponse(),rpe:6,targetRpe:6,completed:true,sameLoad:true,checkedOn:start,
      pain:'none',fatigue:'usual',recovery:'ready'}}];
  const p=generatePlan(m,start,4);
  const across=(id:string,purpose?:string)=>editPlan(p,d=>{
    const s=d.sessions[1],e=makeExercise(id);
    s.date='2026-12-20';
    s.exercises=s.exercises.filter(ex=>ex.kind!=='resistance');
    s.exercises.splice(1,0,{...e,sets:1,reps:6,restSeconds:90,purpose:purpose??e.purpose});
  });
  return {m,p,across};
}

test('주 경계에서 같은 목적의 수행 반응을 공백·유니코드·세부 목적 편집으로 놓치지 않는다',()=>{
  const {m,p,across}=agreement();
  const original=reviewPlan(m,p);
  expect(finalizePlan(m,p,original,'합성').plan.sessions).toHaveLength(8);
  for(const purpose of ['하체 밀기','하체밀기','하체 밀기'.normalize('NFD'),'하체 근력']) {
    const changed=across('chair-squat',purpose);
    expect(reviewIsCurrent(original,m,changed)).toBe(false);
    const r=reviewPlan(m,changed);
    expect(r.findings.some(f=>f.blocking && f.title.includes('수행 반응') && f.detail.includes('2026-12-21'))).toBe(true);
    expect(r.findings.some(f=>f.title.includes('인접 회차') && f.detail.includes('하체'))).toBe(true);
    for(const session of changed.sessions.slice(1,3)) {
      const html=renderToStaticMarkup(createElement(PlanBasis,{member:m,plan:changed,session}));
      expect(html).toContain('겹치는 저항운동·목적');
      expect(html).toContain('하체');
    }
    expect(()=>finalizePlan(m,changed,{...r,findings:[]},'합성')).toThrow(/충돌/);
    const restored=restorePlan(changed,p);
    expect(finalizePlan(m,restored,reviewPlan(m,restored),'합성').plan.sessions).toEqual(p.sessions);
  }
  const other=across('bridge');
  expect(()=>finalizePlan(m,other,reviewPlan(m,other),'합성')).not.toThrow();
});

test('수기 운동의 공백 없는 목적과 연속되는 주간 이동을 적용 전에 차단한다',()=>{
  const {m,p,across}=agreement();
  m.trainingProfile!.familiarOnly=false;
  m.availableWeekdays=null;
  const changed=editPlan(across('chair-squat','하체밀기'),d=>{
    const s=d.sessions[1];
    s.date='2026-12-17';
    const e=s.exercises[1];
    applyExercisePatch(d,s.id,e.id,{cardId:'custom',name:'합성 하체 동작'});
  });
  const options=(plan:Plan)=>proposeAlternatives(m,plan,{scope:'week',week:0,sessionId:plan.sessions[0].id,
    targetFirstDate:'2026-12-17',reason:'시간 조정',goal:'간격 유지'});
  expect(options(changed)).toEqual([]);
  const separate=editPlan(changed,d=>{d.sessions[1].exercises[1].purpose='균형 확인';});
  expect(options(separate)).toHaveLength(1);
  expect(p.sessions[1].date).toBe('2026-12-17');
});

test('같은 머신의 수기 별칭도 주간 세트당 최대 반복 증가를 대조한다',()=>{
  const m=member();
  m.trainingProfile!.familiarOnly=false;
  m.trainingProfile!.familiarResistanceIds=[];
  const p=generatePlan(m,start,4);
  const notice=(plan:Plan)=>reviewPlan(m,plan).findings.find(f=>f.title==='2주 운동량 증가 확인');
  expect(notice(p)).toBeUndefined();
  for(const [id,name] of [['machine-leg-press','레그 프레스'],['machine-leg-press','레그프레스（머신）'],
    ['machine-chest-press','체스트 프레스 머신']]) {
    const changed=editPlan(p,d=>{
      const s=d.sessions[2],e=s.exercises.find(e=>e.cardId===id)!;
      applyExercisePatch(d,s.id,e.id,{name,cardId:'custom',reps:16,load:'현장 확인',intensity:'자각적 노력 0~10 중 4'});
    });
    expect(notice(changed)).toMatchObject({sessionId:p.sessions[2].id,blocking:false});
    expect(notice(changed)!.detail).toContain(name+' 세트당 최대 6 → 16회');
    expect(()=>finalizePlan(m,changed,reviewPlan(m,changed),'합성')).not.toThrow();
    for(const patch of [{equipment:'덤벨'},{name:name+' 보조 동작'},{allocation:{primary:{
      itemId:'다른 기구',equipment:makeExercise(id).equipment,quantity:1}}}]) {
      const other=editPlan(changed,d=>{Object.assign(d.sessions[2].exercises.find(e=>e.name===name)!,patch);});
      expect(notice(other)).toBeUndefined();
    }
    expect(notice(restorePlan(changed,p))).toBeUndefined();
  }
});
