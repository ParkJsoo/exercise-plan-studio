import type { Exercise, Goal, Session } from './model';

// Draft starting points for a normal training week. No measured weight or
// exercise tolerance is inferred from the goal or a past repetition count.
const effort={
  strength:'근력 · 자세가 무너지거나 속도가 떨어지면 멈추세요.',
  hypertrophy:'근비대 · 동작 범위가 줄거나 자세가 흐트러지면 멈추세요.',
};
const reserve={
  strength:'근력 · 같은 자세로 세 번 더 할 여유를 남기세요.',
  hypertrophy:'근비대 · 같은 범위로 두세 번 더 할 여유를 남기세요.',
};
const target={
  strength:'근력 · 자세 유지 기준으로',
  hypertrophy:'근비대 · 목표 반복 기준으로',
};
function setting(ex:Exercise) {
  if (ex.cardId==='chair-squat') return '의자 높이와 손 지지를 맞추세요.';
  if (ex.cardId==='wall-push') return '벽과 발 사이 거리를 맞추세요.';
  if (ex.cardId==='push-up') return '지지면 높이를 맞추세요.';
  if (ex.equipment==='맨몸') return '추가 중량 없이 동작 범위를 맞추세요.';
  if (ex.equipment==='밴드') return '확인한 고정점에서 밴드 장력을 맞추세요.';
  if (ex.equipment.includes('머신')) return '좌석과 가동 범위를 맞춘 뒤 담당자와 가벼운 중량부터 확인하세요.';
  return '담당자와 부하를 정하고 확인한 장비 설정을 유지하세요.';
}

export function goalDose(ex:Exercise,goal:Goal,familiar:boolean) {
  if ((goal!=='strength' && goal!=='hypertrophy') || ex.kind!=='resistance' || ex.cardId==='bird-dog' || ex.cardId==='dead-bug') return;
  return {
    restSeconds:goal==='strength'?120:90,
    intensity:familiar?reserve[goal]:effort[goal],
    load:target[goal]+' '+setting(ex),
  };
}

// Remove only the generated cue when its original movement no longer applies.
export function detachGoalDose(ex:Exercise,goal:Goal,patch:Partial<Exercise>) {
  const base=goalDose(ex,goal,false);
  if (!base || !(['cardId','kind','equipment'] as const).some(k=>patch[k]!=null && patch[k]!==ex[k])) return;
  if (ex.load===base.load && patch.load===undefined) patch.load='';
  if ((ex.intensity===base.intensity || ex.intensity===goalDose(ex,goal,true)?.intensity) && patch.intensity===undefined)
    patch.intensity='';
}

// Compare only an explicit instruction with the reserve printed in the
// current row. Do not derive a target from history, RPE or the goal alone.
function reserveTarget(text:string) {
  // A separate RPE rating never supplies the number of remaining reps.
  const cue=text.replace(/^RPE(?:0[~-]10|6[~-]20)중\d+(?:\.\d+)?[·,]/i,'')
    .replace(/[·,]RPE(?:0[~-]10|6[~-]20)중\d+(?:\.\d+)?/i,'')
    .replace(/하고(?:통증|불편)(?:이)?(?:있으면|시)(?:즉시)?중단하세요$/,'하세요')
    .replace(/^같은(?:자세|범위)로/,'');
  if (/^(?:반복)?여유(?:를)?(?:남기지마세요|(?:남기지말고|없이)(?:진행|수행|실시|반복)(?:하세요|합니다|하십시오))$/.test(cue))return 0;
  const value=cue.match(/^(?:(?:반복여유|RIR)(?:를|는|은|:)?(\d+)(?:회|번)?|([한두세]|\d+)(?:번|회)더할여유)(?:만)?(?:를|을|로|으로)?(?:(?:유지|진행|수행|실시|고정)(?:하세요|합니다|하십시오)?|남기세요|남깁니다|남기십시오)?$/i);
  if(!value)return;
  const number=value[1]??value[2];
  return ['한','두','세'].includes(number)?'한두세'.indexOf(number)+1:Number(number);
}

export function reserveConflict(ex:Exercise,progression:string,session:Session,applies:(scope:string)=>boolean) {
  const min=ex.intensity===reserve.strength?3:ex.intensity===reserve.hypertrophy?2:undefined;
  if(!min || ex.kind!=='resistance' || ex.sideDose || !ex.name.trim())return;
  const compact=(s:string)=>s.normalize('NFKC').replace(/\s/g,'');
  const name=compact(ex.name);
  const fields:[string,string,Exercise?][]=[['진행 안내',progression],['회차명',session.title]];
  for(const row of session.exercises) {
    fields.push(['수행 설명',row.instructions,row],['조절 안내',row.adjustment,row],['부하',row.load,row],
      ['운동 목적',row.purpose,row],['강도',row.intensity,row]);
  }
  for(const [field,value,owner] of fields) {
    if(!/여유|rir/i.test(value))continue;
    for(const quote of value.normalize('NFKC').split(/[\r\n;。!]|\.(?!\d)/)) {
      let historical=false;
      let scope='';
      for(const part of compact(quote).split(/,(?!RPE|RIR)/i)) {
        const prefix=part.match(/^(?:(?:\d+주차?(?:부터|까지|이후)?|\d+회차|[월화수목금토일]요일|\d{4}-\d{2}-\d{2}|\d+월\d+일)(?:에는|에|는|은|:)?)+/)?.[0];
        if(prefix) {
          scope=prefix;
          historical=false;
        } else if(/^(?:지난|이전|저번|과거|어제|전주|기존기록|기록|예시|금지|보류)/.test(part))historical=true;
        if(historical || !applies(scope))continue;
        const text=part.slice(prefix?.length??0);
        const named=text.startsWith(name);
        if(!named && owner!==ex)continue;
        const cue=named?text.slice(name.length).replace(/^(?:는|은|의|:)/,''):text;
        const target=reserveTarget(cue);
        if(target!=null && (target<min || target>3))
          return field+' “'+quote.trim()+'” · '+ex.name+' 강도 “'+ex.intensity+'”와 반복 여유가 다릅니다. 같은 기준으로 맞추세요.';
      }
    }
  }
}
