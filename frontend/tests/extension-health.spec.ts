import {expect,test} from '@playwright/test';
import {aerobicConfirmation,sessionMinutes,blankMember,generatePlan,proposeAlternatives,type AlternativeRequest,type Member} from '../src/studio/model';

test('유산소 연장 · 확인한 단일 무금지 문구와 추가 지시, 별도 초기 분량 동의를 구분한다',()=>{
  const fact={status:'confirmed' as const,value:'대면 확인',source:'합성 담당자',confirmedAt:'2026-12-08'};
  const clear='면담 결과 운동 금지 사항이 없습니다.';
  const m:Member={...blankMember(),age:40,goal:'fitness',minutes:45,daysPerWeek:2,
    experience:'실내 걷기 경험',activity:'실내 이동',equipment:['맨몸'],information:fact,
    health:{...fact,value:clear},restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{aerobicCardId:'walk',maxAerobicMinutes:22,maxResistanceSets:null,familiarResistanceIds:[]}};
  const plan=generatePlan(m,'2026-12-21',1);
  const req:AlternativeRequest={scope:'session',objective:'extend_aerobic',sessionId:plan.sessions[0].id,
    reason:'추가 시간',goal:'다른 운동 유지',targetMinutes:45,maxAddedAerobicMinutes:12};
  const options=()=>proposeAlternatives(m,plan,req);
  expect(options()[0].changed).toContain('20 → 22분');
  for(const note of ['걷기 최대 20분','유산소 연장 금지','현재 운동량 유지']){
    m.health.value=clear+' '+note;
    expect(options(),note).toEqual([]);
  }
  m.health.value=clear;
  m.health.status='unknown';
  expect(options()).toEqual([]);
  m.health.status='confirmed';
  plan.progression='매주 수행 기록과 반응을 확인해 진행을 결정합니다.';
  const initial={...req,targetMinutes:sessionMinutes(plan.sessions[0])+1};
  expect(proposeAlternatives(m,plan,initial)).toEqual([]);
  const check=aerobicConfirmation(m,plan,initial);
  expect(check?.minutes).toBe(21);
  const agreed={...initial,aerobicConfirmationKey:check!.key};
  expect(proposeAlternatives(m,plan,agreed)).toHaveLength(1);
  m.health.value=clear+' 걷기 20분 유지';
  expect(proposeAlternatives(m,plan,agreed)).toEqual([]);
  expect(aerobicConfirmation(m,plan,initial)).toBeFalsy();
});
