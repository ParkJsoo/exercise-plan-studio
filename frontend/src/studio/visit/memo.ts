import { CARDS } from '../model';
import { createVisitAction } from './draft';
import { editVisit } from './edit';
import { memoWalk, deferredGuide } from './guideDraft';
import { interviewCaution, privateInterview, type Excerpts } from './transcript';
import type { VisitDraft } from './types';

export function interviewAnswers({member,place,preference}:VisitDraft) {
  return [member.activity.trim(),member.experience.trim(),place.trim(),member.minutes!=null && member.minutes+'분',preference.trim()].filter(Boolean);
}

// Limit the rewrite to a short question. Never include unrelated interview
// fields or invent a reason for a restriction or a decision to exercise.
export function visitorQuestion(a:Excerpts) {
  const raw=a.question?.trim() ?? '';
  if(interviewCaution(raw)) return raw;
  const text=raw.replace(/^(?:만\s*)?(\d+)\s*(?:세|살)\s+/, (s,n)=>n===a.age?'':s);
  const match=text.match(/^(.*?)(걷기|운동)\s*(시작|조절)\s*(고민|문의|궁금|[?？])$/);
  if(!match) return text;
  const context=match[1].trim()
    .replace(/^야근\s+/, '야근하는 날 ')
    .replace(/비\s*오면\s+/, '비가 오면 ')
    .replace(/우산\s*부담\s+/, '우산이 부담스럽고 ')
    .replace(/(버스|열차|막차|지하철)\s*놓칠까$/, (_,n)=>objectCase(n)+' 놓칠까 걱정돼요.')
    .replace(/(퇴근|출근|점심|아침|저녁)\s*시간\s*부족$/, '$1 시간이 부족해요.');
  const subject=match[2]==='걷기'?'걷기를':'운동을';
  const question=subject+' 어떻게 '+match[3]+'하면 좋을까요?';
  if(!context) return question;
  if(/(요\.|직후|식후|후|전|뒤|마다|에서|에는|에)$/.test(context)) return context+' '+question;
  return context+' · '+question;
}

function objectCase(noun:string) {
  if(!noun) return '';
  const end=noun.charCodeAt(noun.length-1)-0xac00;
  if(end<0 || end>11171) return noun;
  return noun+(end%28?'을':'를');
}

export function reminderText(check:string) {
  return check.trim() ? objectCase(check.trim())+' 미리 확인하세요.' : '';
}

// A counselor can explicitly choose an explanation without recording
// clearance, observations, a selected exercise or an agreement.
export function holdWording(text:string) {
  const parts=text.split(/[.。;；,，/\n]|(?<=[?？])/).map(s=>s.trim());
  const unknown=/^(?:담당자\s*)?허용\s*범위\s*(?:모름|미확인|불명확)$/;
  if(privateInterview(text) || !parts.some(s=>/^(?:구체\s*)?(?:운동|걷기)\s*보류$/.test(s)) ||
     !parts.some(s=>unknown.test(s)) ||
     parts.some(s=>!unknown.test(s) && /허용|허가|정정|변경|취소|번복|철회|하지\s*않|해제|상충|무시|가능\s*판정/.test(s))) return;
  return deferredGuide;
}

// Used only on explicit interview submission. A short memo alone cannot
// complete the health questions or select an action.
export function applyInterview(draft:VisitDraft,a:Excerpts,reason:string,confirmActivity=true) {
  return editVisit(draft,v=>{
    v.fromMemo=true;
    if(!v.nextCheck && a.check) v.nextCheck=reminderText(a.check);
    v.question=a.question!.trim();
    v.reason=reason;
    v.place=a.place?.trim() ?? '';
    v.preference=a.preference?.trim() ?? '';
    const m=v.member;
    m.age=a.age ? Number(a.age) : null;
    m.minutes=a.minutes ? Number(a.minutes) : null;
    m.activity=a.activity?.trim() ?? '';
    m.experience=a.experience?.trim() ?? '';
    m.revision++;
    if(confirmActivity && m.activity && m.experience) m.information={source:'회원 면담',confirmedAt:v.date,status:'confirmed',value:interviewAnswers(v).join('. ')};
    if(a.walkMinutes){
      const card=CARDS.find(c=>c.id==='walk')!;
      v.actions.push({...createVisitAction('exercise'),cardId:card.id,title:card.name,purpose:card.purpose,
        equipment:card.equipment,where:v.place,when:a.when?.trim() ?? '',minutes:Number(a.walkMinutes),
        amount:'휴식 포함 총 '+a.walkMinutes+'분'});
    }
  });
}

export function fieldEligible(draft:VisitDraft,a:Excerpts,text:string) {
  if(draft.actions.length || draft.summary || draft.nextCheck || draft.professional || draft.teachBack ||
    draft.publicFacts || draft.body || draft.member.inventory || draft.member.rehab || draft.handoff.active ||
    draft.member.goal==='rehab' || draft.member.assessments?.length ||
    [draft.member.health,draft.member.restrictions,draft.member.information].some(f=>
      f.status!=='unknown' || f.value || f.source || f.confirmedAt)) return false;
  if(!a.question?.trim() || !a.activity?.trim() || !a.experience?.trim() || !a.place?.trim() || !a.when?.trim() ||
    !a.age || Number(a.age)<18 || Number(a.age)>120 || !a.walkMinutes || !a.minutes ||
    ![a.age,a.walkMinutes,a.minutes].every(s=>/^[1-9]\d{0,2}$/.test(s)) ||
    Number(a.minutes)<Number(a.walkMinutes) || interviewCaution(text) || interviewCaution(Object.values(a).join(' '))) return false;
  // Only simple scheduling and access concerns qualify for the combined
  // answer. A free-form question can carry symptoms or someone else's story.
  const context=a.question.replace(/^(?:만\s*)?\d+\s*(?:세|살)\s*/, '')
    .replace(/(?:걷기|운동)\s*(?:시작|조절)\s*(?:고민|문의|궁금|[?？])$/, '')
    .replace(/(?:출근|퇴근|야근|근무|직전|직후|아침|점심|저녁|식후|오전|오후|주말|평일|시간|운동|수업|모임|독서|산책|걷기|휴식|비가?|오면|우산|부담|버스|열차|지하철|막차|놓칠까|부족|전|후|뒤|에|는|\s)+/g,'');
  if(context) return false;
  // An unaccounted clause may be a correction or a restriction. Use the
  // individual questions in that case, even if the model returned all fields.
  const amounts=[...text.matchAll(/(\d+)\s*분/g)].map(m=>m[1]).sort();
  if(amounts.length!==2 || amounts.join()!==[a.minutes,a.walkMinutes].sort().join()) return false;
  const ages=[...text.matchAll(/(\d+)\s*(?:세|살)/g)];
  if(ages.length!==1 || ages[0][1]!==a.age) return false;
  let rest=text;
  for(const value of [a.question,a.activity,a.experience,a.place,a.preference,a.when,a.check]){
    if(value) rest=rest.replace(value,' ');
  }
  return !rest.replace(/\d+\s*(?:세|살|분)|직장인|여유|확인|가능|걷기|희망|원함|에서|걷고\s*싶(?:어요|음)|[.。,，/／;；|\s]/g,'');
}

export function confirmFieldInterview(draft:VisitDraft) {
  const next=editVisit(draft,v=>{
    const source={source:'회원 면담',confirmedAt:v.date};
    v.member.health={...source,status:'confirmed',value:'현재 불편 없음'};
    v.member.restrictions={...source,status:'not_applicable',value:''};
    v.member.revision++;
  });
  const wording=memoWalk(next,next.actions[0]?.id);
  if(!wording) return null;
  return editVisit(next,v=>Object.assign(v.actions[0],wording));
}
