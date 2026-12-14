import {expect,test} from '@playwright/test';
import {blankMember,editPlan,generatePlan,reviewPlan,finalizePlan,type Member} from '../src/studio/model';
import {projectPlan} from '../src/studio/handoutDocument';

function setup(goal:'strength'|'hypertrophy'){
  const fact={status:'confirmed' as const,value:'운동 공간 확인',source:'합성 면담',confirmedAt:'2026-12-14'};
  const m:Member={...blankMember(),goal,age:40,experience:'맨몸 운동 시연',activity:'규칙적 운동',
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    equipment:['맨몸'],daysPerWeek:2,minutes:45,recentSessions:2,recentResistanceDays:2,recentWeekEnd:fact.confirmedAt,
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['squat','wall-push'],maxResistanceSets:null,maxAerobicMinutes:null,aerobicCardId:null}};
  const plan=generatePlan(m,fact.confirmedAt,3);
  return {m,plan};
}

for(const goal of ['strength','hypertrophy'] as const) {
  test(goal+' · 같은 동작에 다른 반복 여유를 지시하면 해당 회차를 다시 확인한다',()=>{
    const {m,plan}=setup(goal);
    for(const line of ['반복 여유를 남기지 말고 진행하세요.','반복 여유를 1회만 남기세요.',
      'RIR 0으로 진행하세요.','반복 여유 없이 수행하세요.','한 번 더 할 여유를 남기세요.',
      '같은 자세로 한 번 더 할 여유를 남기세요.','반복 여유를 남기지 마세요.',
      'RPE 0~10 중 7 · RIR 1','RIR 1 · RPE 0~10 중 7','RIR 0으로 진행하고 통증이 있으면 중단하세요.']) {
      const p=editPlan(plan,d=>{d.progression='2주차부터 맨몸 스쿼트는 '+line;});
      const r=reviewPlan(m,p);
      const expected=p.sessions.slice(2).map(s=>s.exercises.find(e=>e.cardId==='squat')!.id);
      expect(r.findings.filter(f=>f.blocking).map(f=>f.exerciseId),line).toEqual(expected);
      expect(()=>finalizePlan(m,p,{...r,findings:[]},'합성')).toThrow();
    }
    const s=plan.sessions[0],ex=s.exercises.find(e=>e.cardId==='squat')!;
    for(const row of s.exercises) {
      const original=row.instructions;
      row.instructions='맨몸 스쿼트는 반복 여유 1회를 남기세요.';
      expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toMatchObject([{exerciseId:ex.id}]);
      row.instructions=original;
    }
    for(const text of ['맨몸 스쿼트는 RIR 3, 벽 밀기는 RIR 1','벽 밀기는 RIR 1, 맨몸 스쿼트는 RIR 3']) {
      const p=editPlan(plan,d=>{d.progression='2주차부터는 '+text;});
      expect(reviewPlan(m,p).findings.filter(f=>f.blocking).map(f=>f.exerciseId))
        .toEqual(p.sessions.slice(2).map(t=>t.exercises.find(e=>e.cardId==='wall-push')!.id));
    }
    const mixed=editPlan(plan,d=>{d.progression='지난주 벽 밀기는 RIR 3, 2주차부터 맨몸 스쿼트는 RIR 1로 진행하세요.';});
    expect(reviewPlan(m,mixed).findings.filter(f=>f.blocking).map(f=>f.exerciseId))
      .toEqual(mixed.sessions.slice(2).map(t=>t.exercises.find(e=>e.cardId==='squat')!.id));
    ex.instructions='반복 여유 1회를 남기세요.';
    expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toMatchObject([{exerciseId:ex.id}]);
    ex.intensity='반복 여유 1회';
    const book=projectPlan(finalizePlan(m,plan,reviewPlan(m,plan),'합성'),null,1);
    expect(book.plan!.sessions[0].rows.find(r=>r.name===ex.name)!.intensity).toBe(ex.intensity);
  });
  test(goal+' · 같은 범위와 과거·질문·부정·다른 동작을 구분한다',()=>{
    const {m,plan}=setup(goal);
    const ex=plan.sessions[0].exercises.find(e=>e.cardId==='squat')!;
    for(const note of ['반복 여유 3회를 남기세요.','지난주 맨몸 스쿼트 반복 여유 1회',
      '힙 브리지는 반복 여유 1회를 남기세요.','반복 여유 없이 수행하지 마세요.',
      '반복 여유를 1회만 남길까요?','반복 여유 1회 미만이면 중단하세요.','지난주 벽 밀기 RIR 2, 맨몸 스쿼트 RIR 1','이전 기록: 벽 밀기 RIR 2, 맨몸 스쿼트 RIR 1',
      '저번 주 벽 밀기 RIR 2, 맨몸 스쿼트 RIR 1','전주 벽 밀기 RIR 2, 맨몸 스쿼트 RIR 1',
      '기존 기록: 벽 밀기 RIR 2, 맨몸 스쿼트 RIR 1','RIR 1 · RPE 0~10 중 7로 진행하지 마세요.',
      'RIR 1 · RPE 0~10 중 7이었습니다.','RIR 1 · RPE 0~10 중 7로 진행할까요?','RIR 0 금지','RPE 0~10 중 7','RIR 3 · RPE 0~10 중 7',
      '맨몸 스쿼트는 반복 여유가 1회였습니다.','4주차 맨몸 스쿼트는 반복 여유 0회']) {
      ex.instructions=note;
      expect(reviewPlan(m,plan).findings.filter(f=>f.blocking),note).toEqual([]);
    }
    ex.instructions='RIR 2';
    expect(reviewPlan(m,plan).findings.some(f=>f.blocking)).toBe(goal==='strength');
  });
}
