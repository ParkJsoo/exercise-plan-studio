import { expect, test } from '@playwright/test';
import { choose, initial, measurement, prepare, reply, type Session } from '../src/studio/bodyChat/session';

const send = (s:Session, q:string) => reply(s,prepare(s,q));

test('운동 여건은 항목별로 정정하며 이전 상태를 바꾸지 않는다',()=>{
  const first=send(initial,'집에서 20분씩 운동하고 싶어요.');
  const changed=send(choose(first,'goal','근력 키우기'),'20분이 아니라 10분이에요');
  expect(first.answers).toEqual({place:'집',minutes:'20분'});
  expect(changed.answers).toEqual({goal:'근력 키우기',place:'집',minutes:'10분'});
  expect(initial.turns).toHaveLength(0);
});

test('보류 상태에서는 재대조하거나 질문을 바꿔도 운동 여건을 수정하지 않는다',()=>{
  const active=send(initial,'집에서 20분씩 운동하고 싶어요.');
  const held=measurement(send(active,'의사가 운동을 금지했어요'),null);
  expect(choose(held,'place','야외')).toBe(held);
  expect(send(held,'집에서 30분씩 운동하고 싶어요.').answers).toEqual(active.answers);
  expect(send(held,'운동 제한은 없어요').phase).toBe('held');
});
