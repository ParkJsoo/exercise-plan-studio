import {expect,test} from '@playwright/test';
import {blankMember,editPlan,emptyPlan,finalizePlan,generatePlan,reviewPlan,makeExercise,type Member} from '../src/studio/model';
import {projectPlan} from '../src/studio/handoutDocument';

const date='2026-12-14';
const fact={status:'confirmed' as const,value:'운동 환경 확인',source:'합성 기록',confirmedAt:date};
const m:Member={...blankMember(),age:40,daysPerWeek:2,minutes:45,goal:'strength',
  recentWeekEnd:date,recentSessions:2,recentResistanceDays:2,equipment:['맨몸','덤벨'],
  information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
  experience:'맨몸 운동 시연',activity:'규칙적인 운동'};

test('목표별로 다음 주에 확인할 내용을 전달하고 이전 확정판과 직접 쓴 문구를 유지한다',()=>{
  for(const [goal,focus] of [['strength','반복 횟수'],['hypertrophy','반복 여유'],
    ['fitness','대화'],['body_composition','운동일 수']] as const) {
    const owner={...m,goal};
    const p=generatePlan(owner,date,4);
    const snapshot=finalizePlan(owner,p,reviewPlan(owner,p),'합성');
    const handout=()=>projectPlan(snapshot,null,1).plan!;
    expect(handout().progression).toContain(focus);
    expect(handout().progression).toContain('회복되지 않');
    expect(handout().progression).toContain('담당자');
    expect(handout().checkpoint).toBe('2026-12-20');
    expect(emptyPlan(owner,date,4).progression).not.toBe(p.progression);
    const next=editPlan(p,d=>{d.progression='합의한 방법을 다음 방문에 확인하세요.';});
    expect(projectPlan(finalizePlan(owner,next,reviewPlan(owner,next),'합성'),null,2).plan!.progression).toBe(next.progression);
    expect(handout().progression).toBe(p.progression);
  }
});

test('기간 전체에서 확인되지 않는 주요 운동 목적은 선택 검토로 안내하고 편집 후 다시 계산한다',()=>{
  for(const goal of ['strength','hypertrophy'] as const){
    const owner={...m,goal};
    const p=generatePlan(owner,date,4);
    const gaps=()=>reviewPlan(owner,p).findings.filter(f=>f.title.includes('현재 초안에 없음'));
    expect(gaps()).toEqual([]);
    for(const s of p.sessions)s.exercises=s.exercises.filter(e=>e.kind!=='resistance'||e.purpose==='상체 당기기');
    expect(gaps()).toMatchObject([{blocking:false,title:'상체 밀기·하체 운동은 현재 초안에 없음'}]);
    expect(()=>finalizePlan(owner,p,reviewPlan(owner,p),'합성')).not.toThrow();
    p.sessions[0].exercises.splice(1,0,makeExercise('bridge'),makeExercise('wall-push'));
    expect(gaps()).toEqual([]);
  }
});

test('같은 머신의 별칭과 세부 목적을 적어도 하체 운동을 누락으로 보지 않는다',()=>{
  const owner={...m,equipment:['맨몸','레그 프레스 머신','체스트 프레스 머신','시티드 로우 머신'],daysPerWeek:1};
  const p=generatePlan(owner,date,4);
  const gaps=()=>reviewPlan(owner,p).findings.filter(f=>f.title.includes('현재 초안에 없음'));
  for(const s of p.sessions) {
    const leg=s.exercises.find(e=>e.cardId==='machine-leg-press')!;
    Object.assign(leg,{cardId:'custom',name:'레그 프레스',purpose:'하체 근력',intensity:'보통 노력',load:'현장 확인'});
  }
  expect(gaps()).toEqual([]);
  for(const s of p.sessions)s.exercises.find(e=>e.name==='레그 프레스')!.equipment='맨몸';
  expect(gaps()).toMatchObject([{title:'하체 운동은 현재 초안에 없음'}]);
});
