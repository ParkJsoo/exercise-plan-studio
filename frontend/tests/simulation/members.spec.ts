import { expect, test } from '@playwright/test';
import { cohort, weeks } from './cohort';
import { simulate } from './run';

test('가상 회원 16명의 24주 수행 반응과 확정 이력을 다시 검사한다',()=>{
  expect(cohort).toHaveLength(1536);
  expect(new Set(cohort.map(p=>JSON.stringify(p))).size).toBe(cohort.length);
  for(let i=0;i<16;i++) {
    // A coprime stride varies the movement, goal, schedule, scale and path.
    const id = (i*101)%cohort.length;
    const decisions:string[] = [];
    simulate(cohort[id],(_week,_signal,kind)=>decisions.push(kind));
    expect(decisions).toHaveLength(weeks);
    expect(new Set(decisions)).toEqual(new Set(['maintain','reduce','increase','hold','check']));
  }
});
