import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  applyAlternative, blankMember, editPlan, finalizePlan, generatePlan, type Member,
  proposeAlternatives, reviewPlan, sessionMinutes, totals,
} from '../src/studio/model';

test('계획·상담·가져오기 모델은 화면에 의존하지 않고 순환 참조 없이 실행된다', () => {
  const visited = new Set<string>();
  function visit(file: string, stack: string[]) {
    if (stack.includes(file)) throw Error([...stack, file].join(' → '));
    if (visited.has(file)) return;
    visited.add(file);
    // Follow emitted imports and re-exports only. Shared types can refer to each other.
    const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
      fileName: file, compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
    });
    const js = ts.createSourceFile(file, outputText, ts.ScriptTarget.ESNext);
    for (const statement of js.statements) {
      if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
      const source = statement.moduleSpecifier;
      if (source && ts.isStringLiteral(source)) {
        if (!source.text.startsWith('.')) throw Error(file+' → '+source.text);
        // Business rules can only depend on other pure TS modules.
        // Keep browser, component and storage adapters outside the graph.
        const target = resolve(dirname(file), source.text + '.ts');
        if (/\/(?:storage|visitStorage|vault|handoutPdf)\.ts$/.test(target)) throw Error(file+' → '+target);
        visit(target, [...stack, file]);
      }
    }
  }
  for (const entry of ['model', 'visitModel', 'importer']) {
    visit(fileURLToPath(new URL('../src/studio/'+entry+'.ts', import.meta.url)), []);
  }
});

test('공개 모델에서 2주 계획 생성부터 단축·재검토·확정까지 같은 판을 사용한다', () => {
  const start = '2026-12-14';
  const fact = { status:'confirmed' as const, source:'교육용 합성 사례', confirmedAt:start };
  const member: Member = {
    ...blankMember(), age:35, daysPerWeek:2, minutes:30, equipment:['맨몸'],
    experience:'걷기와 맨몸 스쿼트 경험', activity:'출퇴근 걷기 주 3회 20분',
    information:{...fact, value:'실내 맨몸 운동 가능'}, health:{...fact, value:'현재 증상 없음'},
    restrictions:{...fact, status:'not_applicable', value:''},
  };
  const draft = generatePlan(member, start, 2);
  const walk = (session: typeof draft.sessions[number]) => session.exercises.find(ex => ex.cardId === 'walk')!;
  const edited = editPlan(draft, plan => { walk(plan.sessions[0]).minutes = 25; });
  expect(walk(draft.sessions[0]).minutes).toBe(17);
  expect(sessionMinutes(edited.sessions[0])).toBe(37.9);
  const prior = reviewPlan(member, edited, 1);
  expect(prior.findings.some(f => f.blocking && f.title === '회당 시간 제한 초과')).toBe(true);
  const [choice] = proposeAlternatives(member, edited, {
    scope:'session', sessionId:edited.sessions[0].id, objective:'shorten_session', targetMinutes:30,
    keepVolume:'sets', reason:'운동 시간 부족', goal:'저항운동 세트 유지',
  }, 1);
  expect(() => applyAlternative(member, edited, choice, 2)).toThrow(/바뀌었습니다/);
  const changed = applyAlternative(member, edited, choice, 1);
  expect(() => finalizePlan(member, changed, prior, '합성 확인자', 1)).toThrow(/다시 검토/);
  const result = finalizePlan(member, changed, reviewPlan(member, changed, 1), '합성 확인자', 1);
  expect(totals([result.plan.sessions[0]])).toMatchObject({ minutes:30, sets:6, aerobicMinutes:17.1 });
  expect(result.plan.sessions.slice(1)).toEqual(draft.sessions.slice(1));
  expect(Object.isFrozen(walk(result.plan.sessions[0]))).toBe(true);
});

test('측정값 검사는 지표마다 허용한 단위와 수치 범위를 적용한다',async()=>{
  const {metrics,metricName,validReading}=await import('../src/studio/bodyMeasurement');
  expect(new Set(metrics.map(item=>item.id)).size).toBe(metrics.length);
  for(const {id,label,units} of metrics){
    expect(metricName(id)).toBe(label);
    for(const unit of ['kg','lb','%','cm','in','g','']) {
      expect(validReading(id,10,unit),id+' '+unit).toBe(units.includes(unit));
    }
    for(const n of [0,-1,NaN,Infinity]) expect(validReading(id,n,units[0])).toBe(false);
  }
  expect(validReading('fatPercent',100,'%')).toBe(true);
  expect(validReading('fatPercent',100.1,'%')).toBe(false);
  expect(validReading('unknown',10,'kg')).toBe(false);
});
