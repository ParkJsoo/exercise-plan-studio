import { expect, test } from '@playwright/test';
import { longitudinal, profiles } from './scenario';

test('건강·재활 시뮬레이션 · 상태 변경과 새 지시가 이전 검토·대안·확정판에 미치는 영향',()=>{
  const all=[...profiles()];
  expect(all).toHaveLength(1080);
  for(let i=0;i<all.length;i+=37)
    longitudinal(all[i],(step,want,actual,detail)=>expect(actual,i+' '+step+' '+(detail??'')).toBe(want));
});
