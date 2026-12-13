import {CARDS, type Member} from './model';
import {doseOptions, doseText, recordProblem, sameAmount, type Dose, type ResistanceRecord} from './resistanceDose';

type Agreement = {cardId:string; name:string; dose:Dose; quote:string};
type Check = {
  source:string; detail:string; status:'unknown'|'conflict'|'linked';
  agreement?:Agreement; candidate?:ResistanceRecord; equipment?:string;
};

// Only a marked agreement with an unambiguous movement, unit and scope is actionable.
// A record, a limit or a conditional suggestion must never silently seed a start.
function readPart(quote:string):Agreement | undefined {
  const match=quote.match(/^([^()]+?)(?:\s*\(([^()]+)\))?\s+(\d+)\s*세트\s*[×xX*]\s*(\d+)\s*회\s*[,·]?\s*(?:세트\s*사이(?:\s*휴식)?|휴식)\s*(\d+)\s*초$/);
  if (!match) return;
  const [,name,equipment,s,r,t]=match;
  const card=CARDS.find(c=>c.kind==='resistance' && c.name===name.trim());
  if (!card || (equipment && equipment.trim()!==card.equipment)) return;
  const dose={sets:Number(s),reps:Number(r),restSeconds:Number(t)};
  if (!Object.values(dose).every(Number.isSafeInteger) || !dose.sets || !dose.reps) return;
  return {name:card.name,cardId:card.id,dose,quote};
}

export function memoChecks(member:Member):Check[] {
  if (member.goal==='rehab' || member.rehab) return [];
  const items:Agreement[]=[], checks:Check[]=[];
  const fields=[member.information.value,member.activity,member.experience];
  for (const field of fields) {
    const text=field.normalize('NFKC').replace(/[ \t]+/g,' ');
    const groups=text.split(/(?:이번\s*(?:계획\s*)?합의(?:량)?|시작량\s*합의|합의한\s*시작량)\s*(?:는|은|[:·])?\s*/).slice(1);
    for (const group of groups) {
      const source=group.replace(/^(?:해당 동작이 있는 )?(?:모든 회차에 적용|매회 적용)[.\s:]+/,'').split(/[.\n。]/,1)[0].trim();
      if (!/\d+\s*세트/.test(source)) continue;
      for (const part of source.split('/')) {
        const item=readPart(part.trim());
        if (item) items.push(item);
        else checks.push({source:part.trim(),status:'unknown',detail:'합의한 동작·분량 또는 적용 범위를 구분할 수 없습니다. 모든 회차에 적용할 값은 아래 예시처럼 적고, 과거 기록과 회차별 예외는 별도 문장으로 구분하세요.'});
      }
    }
  }
  const profile=member.trainingProfile;
  for (const agreement of items) {
    const {name,cardId,dose,quote:source}=agreement;
    const index=items.findIndex(a=>a.cardId===cardId);
    if (items[index]!==agreement) continue;
    const row=profile?.resistanceRecords?.find(r=>r.cardId===cardId);
    const conflict=items.find(a=>a.cardId===cardId && !sameAmount(a.dose,dose));
    const base={source,agreement};
    if (conflict) {
      checks.push({...base,status:'conflict',detail:name+' 합의가 서로 다릅니다. '+doseText(dose)+' / '+doseText(conflict.dose)+' · 원문을 다시 확인하세요.'});
      continue;
    }
    if (row?.start && sameAmount(row.start,dose) && !recordProblem(member,row)) {
      checks.push({...base,status:'linked',detail:name+' · 시작량과 일치'});
      continue;
    }
    const options=doseOptions(member,cardId);
    const option=row ? options.find(o=>o.key===row.equipmentKey) : options.length===1 ? options[0] : undefined;
    const candidate:ResistanceRecord={...(row??{cardId,equipmentKey:option?.key??'',agreementOnly:true,performedOn:'',source:'',
      observed:{sets:null,reps:null,restSeconds:null}}),start:dose};
    const issue=recordProblem(member,candidate);
    const detail=name+' · 메모 '+doseText(dose)+(row?.start?' / 입력 '+doseText(row.start):' · 시작량 연결 필요');
    checks.push({...base,status:row?.start?'conflict':'unknown',detail:detail+(issue?' · '+issue:''),
      candidate:issue || !option ? undefined : candidate,equipment:option?.label});
  }
  return checks;
}
