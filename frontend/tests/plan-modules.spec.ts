import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  applyAlternative, blankMember, editPlan, finalizePlan, generatePlan, type Member,
  proposeAlternatives, reviewPlan, sessionMinutes, totals,
} from '../src/studio/model';

test('계획 모델의 실행 의존성은 공개 진입점이나 상위 모듈로 되돌아가지 않는다', () => {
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
      if (source && ts.isStringLiteral(source) && source.text.startsWith('.')) {
        visit(resolve(dirname(file), source.text + '.ts'), [...stack, file]);
      }
    }
  }
  visit(fileURLToPath(new URL('../src/studio/model.ts', import.meta.url)), []);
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
