import { generatePlan, reviewPlan } from '../../src/studio/model';
import { checkNote, notes } from './notes';
import { restrictionIssue } from '../../src/studio/restrictionNotes';

import { expect, test } from '@playwright/test';
import { longitudinal, profiles, member, start } from './scenario';

test('건강·재활 시뮬레이션 · 상태 변경과 새 지시가 이전 검토·대안·확정판에 미치는 영향',()=>{
  const all=[...profiles()];
  expect(all).toHaveLength(1080);
  for(let i=0;i<all.length;i+=37)
    longitudinal(all[i],(step,want,actual,detail)=>expect(actual,i+' '+step+' '+(detail??'')).toBe(want));
});

test('건강·재활 시뮬레이션 · 허가 대기와 운동별 금지 원문을 생성·검토·확정에 적용한다',()=>{
  for(const note of notes())
    checkNote(note,(step,want,actual,detail)=>expect(actual,JSON.stringify({note,step,detail})).toBe(want));
  for(const [name,cardId] of [['푸시업','push-up'],['팔굽혀펴기','push-up'],['의자 스쿼트','chair-squat']]) {
    const m=member('walk');
    m.health.value=name+' 허가 요청 중';
    expect(restrictionIssue(m,{cardId,name:'확인 동작'})?.detail).toContain(m.health.value);
    expect(restrictionIssue(m,{cardId:'walk',name:'걷기'})).toBeNull();
  }
});

test('진행 조건의 승인 전제와 별개로 적힌 금지 기록도 대조한다',()=>{
  const m=member('cycle');
  const p=generatePlan(m,start,1);
  p.progression=m.rehab!.progression='의사 승인 후 걷기 6분 시행';
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  for(const scope of ['health','progression']) {
    const changed=structuredClone(m),plan=structuredClone(p);
    if(scope==='health') changed.health.value='걷기 금지';
    else plan.progression=changed.rehab!.progression+='; 걷기 금지';
    expect(reviewPlan(changed,plan).findings.some(f=>f.blocking && f.detail.includes('걷기 금지'))).toBe(true);
  }
});
