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

test('복수 출처에 같은 상한이 있어도 실제 용량을 기준으로 검사한다',()=>{
  const m=member('squat');
  m.health.value=m.rehab!.progression='스쿼트 최대 2세트';
  const p=generatePlan(m,start,1);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  for(const text of ['스쿼트 최대 1세트','스쿼트 금지']) {
    m.health.value=text;
    expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.detail.includes(text))).toBe(true);
  }
});

test('조절 안내의 상한이 별도 출처보다 높으면 실제 실행량이 맞아도 차단한다',()=>{
  for(const field of ['instructions','adjustment','load','intensity','purpose'] as const)for(const [caption,blocked] of [['스쿼트 최대 4세트',true],['스쿼트 3세트 이상 금지',false],
    ['스쿼트 3세트 초과 금지',true],['스쿼트 세트당 6회 이하',false]] as const) {
    const m=member('squat');
    m.health.value='스쿼트 최대 2세트';
    m.rehab!.allowed[0][field]=caption;
    if(blocked)expect(()=>generatePlan(m,start,1)).toThrow('더 높은 상한');
    else expect(()=>generatePlan(m,start,1)).not.toThrow();
  }
});
