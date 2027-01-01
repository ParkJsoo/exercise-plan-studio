import { expect, test } from '@playwright/test';
import { blankMember } from '../src/studio/plan/member';
import { draftRequirements } from '../src/studio/workspace/usePlanSetup';

test('초안 생성과 입력 안내는 동일한 순서와 범위를 사용한다', () => {
  const member = blankMember();
  const initial = draftRequirements(member, false);
  expect(initial.draftError).toBeUndefined();
  expect(initial.required.map(field => field.name)).toEqual(['나이', '주당 횟수', '회당 시간']);
  const invalid = draftRequirements({...member, age: 17, daysPerWeek: 8, minutes: 241}, true);
  expect(invalid.underage).toBe(true);
  expect(invalid.draftError).toContain('18세');
  expect(invalid.required).toHaveLength(3);
  for (const inputs of [{age: 18, daysPerWeek: 1, minutes: 1}, {age: 120, daysPerWeek: 7, minutes: 240}]) {
    const complete = draftRequirements({...member, ...inputs}, true);
    expect(complete.required).toEqual([]);
    expect(complete.draftError).toBeUndefined();
  }
  const missing = draftRequirements({...member, age: 30, daysPerWeek: 2, minutes: 241}, true);
  expect(missing.required.map(field => field.name)).toEqual(['회당 시간']);
  expect(missing.draftError).toContain('240분');
});
