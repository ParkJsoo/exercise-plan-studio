import {test,expect} from '@playwright/test';
import {comparisonReducer as reduce} from '../src/studio/comparisonState';
import {restoreDraft} from '../src/studio/restoreDraft';
import {blankMember,generatePlan,reviewPlan,finalizePlan,type AlternativeRequest} from '../src/studio/model';
import type {SavedWorkspace} from '../src/studio/storage';

test('대안 상태 · 입력 변경, 닫기, 같은 내용 재시작 뒤 이전 검색을 폐기한다',()=>{
  const request:AlternativeRequest={scope:'session',objective:'extend_aerobic',goal:'시간',reason:'변경',aerobicConfirmationKey:'old'};
  const open=reduce(null,{type:'open',request});
  const late={type:'results' as const,request,results:{options:[]}};
  const edited=reduce(open,{type:'edit',patch:{goal:'직접 입력'},goalLabel:'기본'});
  expect(edited!.request.aerobicConfirmationKey).toBeUndefined();
  expect(reduce(edited,late)).toBe(edited);
  const next=reduce(edited,{type:'edit',patch:{targetMinutes:20},goalLabel:'기본'});
  expect(next!.request.goal).toBe('직접 입력');
  expect(reduce(reduce(edited,{type:'close'}),late)).toBeNull();
  const again=reduce(null,{type:'open',request:{...request}});
  expect(reduce(again,late)).toBe(again);
  const complete=reduce(open,late);
  expect(complete!.results).toBe(late.results);
  expect(reduce(complete,{...late,results:{options:[]}})).toBe(complete);
});

test('저장본 복원 · 새 확정본을 유지하고 판번호와 본문이 충돌하면 기존 작업 보존',()=>{
  const fact={status:'confirmed' as const,value:'합성 기록',source:'합성',confirmedAt:'2026-12-11'};
  const member={...blankMember(),age:37,daysPerWeek:2,minutes:34,equipment:['맨몸'],experience:'직접 확인',activity:'출퇴근 걷기',
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable' as const,value:''}};
  const plan=generatePlan(member,'2026-12-17',2);
  const make=()=>({snapshot:finalizePlan(member,plan,reviewPlan(member,plan),'합성'),body:null});
  const a=make(),b=make();
  const saved:SavedWorkspace={version:1,member,plan,setup:{mode:'new',weeks:2,startDate:plan.startDate,source:''},body:null,bodyRevision:0,finals:[a]};
  const before=structuredClone(saved);
  expect(restoreDraft(saved,[a,b]).restoredFinals).toEqual([a,b]);
  expect(()=>restoreDraft(saved,[b])).toThrow(/판번호/);
  expect(()=>restoreDraft(saved,[{...a,snapshot:{...a.snapshot,confirmedBy:'다른 확인자'}}])).toThrow(/내용/);
  expect(saved).toEqual(before);
});
