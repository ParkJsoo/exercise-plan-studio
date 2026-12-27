import { choicePrompts } from '../../exerciseChoicesModel';
import { seoulDate, validDate } from '../../model';
import { unresolved } from '../../tools';
import { interviewAnswers } from '../memo';
import type { VisitDraft } from '../types';
import { mentionsAlias } from './client';
import { facilityQuestion } from './extract';
import { applyPatch, previewPatch, reviewSignals, type PatchSelection } from './patch';
import type { InterviewSession, Turn } from './types';

const starting=/^(?:걷기|운동)(?:를|을|는)?\s*(?:어떻게\s*)?시작(?:할까요|하고\s*싶어요)?[.?!]?$/;
const singleGoal=/^(?:(?:체력|근력|지구력)(?:을)?\s*(?:키우고|기르고|늘리고)\s*싶어요|(?:체력|근력|지구력)\s*(?:향상|증진)|운동\s*조절|몸을\s*(?:좀\s*)?움직이고\s*싶어요)[.!]?$/;

function covered(t:Turn,values:PatchSelection['values']){
  if(!t.asked || t.kind==='note' || t.correction)return false;
  const text=t.text.trim();
  if(/모르|모름|몰라|불확실|미확인|미정|아마|글쎄|잘\s*모|기억|나중|애매|보류|거절|싶지|빼|제외|말고|싫|안\s*하|안\s*해|않|취소|정정|잘못/.test(text))return false;
  if(unresolved(text) || /미응답|답변\s*없|알\s*수\s*없|무응답|못\s*정|모르겠/.test(text))return false;
  if(t.asked==='purpose')return text===values.question && (starting.test(text) || singleGoal.test(text));
  if(t.asked==='place' || t.asked==='minutes'){
    // A short matched span must not conceal another instruction in the same reply.
    const compact=text.replace(/\s/g,'').replace(/[.!。]$/,'');
    const place=values.place!.replace(/\s/g,''),minutes=values.minutes!.replace(/\s/g,'');
    return [place,minutes,place+minutes,place+'에서'+minutes,place+'에서'+minutes+'가능해요',
      place+'에서'+minutes+'가능합니다',minutes+'가능해요'].includes(compact);
  }
  return (t.asked==='activity' || t.asked==='experience' || t.asked==='preference') &&
    text===values[t.asked] && !/[?？]|상관없|모호|미상|무응답|패스|확인\s*필요|비선호|별로|때만|에만/.test(text);
}

// Single confirmation is available only for a new visit with no prior decisions.
// The ordinary editor handles conflicts, private notes and individual overrides.
export function summarizeInterview(draft:VisitDraft,s:InterviewSession,alias:string,
                                   suggestions:PatchSelection['values'],chosenReason?:string){
  const m=draft.member;
  if(s.next.kind!=='review' || !s.next.ready || s.previous || s.privateNote || s.clarify || s.hold || s.safety ||
     s.handoff || s.turns.some(t=>t.kind==='note' || t.correction || t.containsAlias || mentionsAlias(t.text,alias)) ||
     !validDate(draft.date) || draft.date>seoulDate() || m.rehab || m.exerciseChoices?.length ||
     draft.question || draft.reason || draft.place || draft.preference || m.activity || m.experience || m.minutes!=null ||
     [m.information,m.health,m.restrictions].some(f=>f.status!=='unknown' || f.source || f.value || f.confirmedAt))return;
  const facility=s.purpose==='facility';
  const request=suggestions.question;
  if(!request || !s.candidates.some(c=>c.field==='request' && c.state==='proposed' && c.quote===request))return;
  const phrase=facility && facilityQuestion(request);
  if(facility && !phrase)return;
  if(!facility && (s.purpose!=='practice' || !suggestions.activity || !suggestions.experience ||
      !suggestions.place || !suggestions.minutes || !s.turns.every(t=>covered(t,suggestions)) ||
      s.candidates.some(c=>c.state!=='proposed' ||
        c.source==='model' || c.field==='equipment' || c.field==='barrier')))return;
  const knownReason=facility?'시설·이용 문의':starting.test(request.trim())?'운동 시작':'';
  const reason=knownReason || chosenReason;
  const values:PatchSelection['values']=phrase?{question:phrase}:{...suggestions};
  if(reason)values.reason=reason;
  if(Object.values(values).some(v=>!v?.trim() || mentionsAlias(v,alias)))return;
  const risk=reviewSignals(s,values);
  if(risk.safety || risk.hold)return;
  try{
    const patch=previewPatch(draft,s,{values});
    if(patch.changes.some(c=>c.target!=='reason' && !c.turnIds.length))return;
    const next=applyPatch(draft,s,patch);
    if(facility)return {next,values,facility,request,knownReason};
    // Mirror the explicit "이 답변으로 활동 여건 확인" action in the editor.
    next.member.information={source:'회원 면담',confirmedAt:next.date,status:'confirmed',
      value:interviewAnswers(next).join('. ')};
    const prompts=choicePrompts(next.member);
    const [pick]=prompts;
    if(prompts.length){
      if(prompts.length!==1 || pick.timed || pick.medical || pick.kind!=='prefer' || !pick.cardId ||
         s.turns.some(t=>!t.quick && (t.asked==='activity' || t.asked==='experience')) ||
         pick.memo.field!=='information' || pick.memo.quote!==values.preference ||
         !s.candidates.some(c=>c.field==='preference' && c.source==='choice' && c.quote===pick.memo.quote))return;
      const {cardId,kind,memo}=pick;
      next.member.exerciseChoices=[{cardId,kind,memo,from:'',to:''}];
    }
    return {next,values,facility,request,knownReason,preference:pick?.memo.quote};
  }catch{
    // Show the ordinary comparison and its field-level validation instead.
    return;
  }
}
