import { weightLossContext } from '../bodyChat/goal';
import { aerobicNotes } from '../aerobicNotes';
import { classify } from '../bodyAdvice';
import { answerContext, clockWindow, explicitCeiling } from '../bodyChat/answerContext';
import { needsHealthReview, negativeHistory } from '../bodyChat/interview';
import { frequencyValue } from '../bodyChat/planAnswers';
import type { Session } from '../bodyChat/session';
import { choicePrompts, hasExerciseRefusal, onlyHistoryOrRelease } from '../exerciseChoicesModel';
import { blankMember } from '../plan/member';
import { minutesValue, signals } from '../interview/extract';

// A second clause may describe an inability or an unresolved restriction
// without naming a catalog exercise. Keep complete history answers distinct.
function possibleLimit(clause:string) {
  const q=clause.replace(/\s/g,'');
  if(negativeHistory(clause,'activity') || onlyHistoryOrRelease(clause))return false;
  if(/^(?:(?:직장|회사|학교)(?:이|가)?멀어서|야근때문에|시간이부족해서)(?:자주|거의)?못(?:해요|하고있어요|합니다)$/.test(q))return false;
  if(/^(?:평일|주말|[월화수목금토일]요일|퇴근후)(?:에|에는|은|는)?(?:운동)?할수있을것같아요$/.test(q))return false;
  const uncertain=/모르|몰라|미확인|미정|불확실|확실하지|상충|확인필요|가능한지|해도될|해도되|괜찮을|할수있을/;
  const refusal=/빼|원치|원하지|멈추|멈춰|지워|삭제|없애|안되|안돼/;
  const difficulty=/수가?없|어렵|어려|(?<!마)무리|불가능|못|곤란|부담|힘듭|아려|아리다/;
  return hasExerciseRefusal(clause) || uncertain.test(q) || refusal.test(q) || difficulty.test(q);
}

export function blocked(text:string) {
  // These exact answers describe absence only. They never establish clearance.
  if(!text || negativeHistory(text,'activity') || classify(text,null)==='restriction')return false;
  const rest=weightLossContext(text);
  if(rest?.some(possibleLimit))return true;
  // “빼고” in a goal must not attach to a nearby activity in either
  // exclusion check. Health and dose checks still see the original text.
  const choices=rest?.join('.') ?? text.normalize('NFKC');
  const compact=choices.replace(/\s/g,'');
  const context={...blankMember(),activity:text};
  return needsHealthReview(text) || signals(text).hold ||
    /하지마|하지말|할수없|제외|빼(?:줘|주|고|세요|자)|생략|안된|쉬어|못하게|최대|상한|(?:요일|주말|평일|번)만|(?:\d+|한|두|세|네|반|다섯|여섯|일곱)(?:시간반?|분|초|회|번|세트)(?:이내|까지|이하|미만|만)/.test(compact) ||
    choicePrompts({...context,activity:choices}).some(p=>p.kind!=='prefer') || aerobicNotes(context).length>0;
}

// Only fully parsed availability statements can distinguish an occasional
// upper bound from a general restriction. Recheck it after later edits.
export function blockedTurn(text:string,answers:Session['answers']){
  // Inability to save/delete the plan is not an exercise restriction.
  // Match only a standalone help question, never a mixed statement.
  if(/^(?:왜)?(?:저장한|내)?(?:운동)?(?:계획|루틴|운동표)(?:은|는|을|를)?(?:왜)?(?:삭제|저장)할수없(?:나요|어요|죠|습니까)[?!.]*$/.test(text.normalize('NFKC').replace(/\s/g,'')))return false;
  const source=text.normalize('NFKC');
  if(!/까지|만|이내|이하/.test(source))return blocked(text);
  const window=clockWindow(source);
  if(window)return blocked(source.replace(window.source,'시간대'));
  for(const field of ['minutes','frequency'] as const){
    const cap=explicitCeiling(field,source);
    const limit=cap || answerContext(field,source)?.ceiling;
    if(!limit)continue;
    const value=answers[field]??'';
    const selected=field==='minutes'?minutesValue(value):frequencyValue(value);
    return !selected || selected>limit || (!cap && blocked(source.replace('까지','')));
  }
  return blocked(text);
}
