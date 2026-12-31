import { expect, test } from '@playwright/test';
import { equipmentValues, frequencyValue, parsePlanAnswers, weekdayValues } from '../src/studio/bodyChat/planAnswers';

test('주당 횟수와 단위가 명확한 답만 제안한다',()=>{
  for(const [index,word] of ['한','두','세','네','다섯','여섯','일곱'].entries()){
    expect(parsePlanAnswers('일주일에 '+word+' 번 가능해요')).toEqual({frequency:'주 '+(index+1)+'회'});
    expect(frequencyValue('주 '+(index+1)+'회')).toBe(index+1);
  }
  expect(parsePlanAnswers('두 번이요','frequency')).toEqual({frequency:'주 2회'});
  expect(parsePlanAnswers('두 번이요')).toEqual({});
  for(const text of ['주 0회','주 8회','주 2.5회','주 2~3회','주 2회 또는 3회','3세트','3일','한 달에 두 번','주 3회, 주 4회']){
    expect(frequencyValue(text),text).toBeUndefined();
    expect(parsePlanAnswers(text,'frequency'),text).toEqual({});
  }
});

test('요일은 ISO 순으로 정리하고 무관과 미확인을 구분한다',()=>{
  for(const text of ['월수금','월, 수, 금','수요일과 금요일, 월요일에 가능해요','금·수·월'])
    expect(parsePlanAnswers(text),text).toEqual({weekdays:'월·수·금'});
  expect(weekdayValues('화목토일')).toEqual([2,4,6,7]);
  expect(parsePlanAnswers('일','weekdays')).toEqual({weekdays:'일'});
  expect(parsePlanAnswers('일')).toEqual({});
  expect(parsePlanAnswers('요일은 상관없어요')).toEqual({weekdays:'요일 상관없음'});
  expect(weekdayValues('요일 상관없음')).toBeUndefined();
  for(const text of ['월요일과 월요일','월~금','월 아니면 화','월요일은 안 돼요','매일','요일은 아직 몰라요'])
    expect(parsePlanAnswers(text,'weekdays'),text).toEqual({});
});

test('실제 사용 가능한 장비를 해석하고 단독 부재 답변은 장비 질문에서만 인정한다',()=>{
  expect(equipmentValues('장비 없음')).toEqual(['맨몸']);
  expect(equipmentValues('밴드, 덤벨과 고정식 자전거가 있어요')).toEqual(['밴드','덤벨','자전거']);
  expect(parsePlanAnswers('장비가 없어요')).toEqual({equipment:'장비 없음'});
  expect(parsePlanAnswers('없어요','equipment')).toEqual({equipment:'장비 없음'});
  expect(parsePlanAnswers('주 2회, 없어요','equipment')).toEqual({});
  expect(parsePlanAnswers('없어요','frequency')).toEqual({});
  for(const text of ['자전거','운동 시설','5kg 덤벨','밴드와 저항 밴드','덤벨은 없어요','덤벨은 빼 주세요','장비 없음, 덤벨']){
    expect(equipmentValues(text),text).toBeUndefined();
    expect(parsePlanAnswers(text,'equipment'),text).toEqual({});
  }
});

test('횟수·요일·장비의 복합 문장을 각각 확인 가능한 후보로 만든다',()=>{
  const answers=parsePlanAnswers('주 2회, 월요일과 목요일에 가능하고 덤벨과 밴드가 있어요.');
  expect(answers).toEqual({frequency:'주 2회',weekdays:'월·목',equipment:'덤벨·밴드'});
  expect(frequencyValue(answers.frequency!)).toBe(2);
  expect(weekdayValues(answers.weekdays!)).toEqual([1,4]);
  expect(equipmentValues(answers.equipment!)).toEqual(['덤벨','밴드']);
  expect(parsePlanAnswers('주 3회 월수금 장비 없음')).toEqual({frequency:'주 3회',weekdays:'월·수·금',equipment:'장비 없음'});
  expect(parsePlanAnswers('밴드, 고정식 자전거, 주 두 번')).toEqual({frequency:'주 2회',equipment:'밴드·고정식 자전거'});
});

test('일부만 떼면 조건이나 주체가 사라지는 문장은 보류한다',()=>{
  for(const text of ['아마 주 2회','예전에 주 3회','주 2회 가능할까요?','친구는 주 2회, 화목',
    '주 2회 가능하고','주 2회이고','월요일 2회','주 2회, 덤벨이 있고',
    '주 3회가 아니라 주 2회','주 2회, 무릎 통증','월수금, 덤벨은 못 써요','주 2회, 덤벨과 밴드가 있었어요',
    '주 2회, 월수금 중 하루','주 2회, 월수금이지만 금요일은 안 돼요','주 2회, 월수금, 주 2회'])
    expect(parsePlanAnswers(text,'frequency'),text).toEqual({});
});
