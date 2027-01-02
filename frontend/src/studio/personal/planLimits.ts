import { personalGoal } from '../bodyChat/goal';
import { aerobicNotes } from '../aerobicNotes';
import { classify } from '../bodyAdvice';
import { answerContext, clockWindow, explicitCeiling } from '../bodyChat/answerContext';
import { needsHealthReview, negativeHistory } from '../bodyChat/interview';
import { frequencyValue } from '../bodyChat/planAnswers';
import type { Session } from '../bodyChat/session';
import { choicePrompts } from '../exerciseChoicesModel';
import { blankMember } from '../plan/member';
import { minutesValue, signals } from '../interview/extract';

export function blocked(text:string) {
  // These exact answers describe absence only. They never establish clearance.
  if(!text || negativeHistory(text,'activity') || classify(text,null)==='restriction')return false;
  // “살을 빼고 싶어요” describes a goal. Keep every other clause for the
  // exclusion check, including requests such as “스쿼트는 빼고 싶어요”.
  const compact=text.normalize('NFKC').split(/[.!。,]/).map(clause=>
    personalGoal(clause)==='body_composition' ? '체지방관리' : clause).join('.').replace(/\s/g,'');
  const context={...blankMember(),activity:text};
  return needsHealthReview(text) || signals(text).hold ||
    /하지마|하지말|할수없|제외|빼(?:줘|주|고|세요|자)|생략|안된|쉬어|못하게|최대|상한|(?:요일|주말|평일|번)만|(?:\d+|한|두|세|네|반|다섯|여섯|일곱)(?:시간반?|분|초|회|번|세트)(?:이내|까지|이하|미만|만)/.test(compact) ||
    choicePrompts(context).some(p=>p.kind!=='prefer') || aerobicNotes(context).length>0;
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
