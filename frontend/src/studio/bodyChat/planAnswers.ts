import { QUESTION_LIMIT } from '../chat/question';
import { weekdayNames } from '../weekdays';

import type { PlanField } from './fields';
type Proposals=Partial<Record<PlanField,string>>;

const compact=(text:string)=>text.trim().replace(/[.!。]+$/,'').replace(/\s/g,'');
const ending=/(?:이요|이에요|예요|입니다|요)$/;
const available=/(?:은|는|이|가|에|에는|만)?(?:운동)?(?:가능(?:해요|합니다|하다)?|할수있어요|할수있습니다|돼요|됩니다)$/;
const counts=['한','두','세','네','다섯','여섯','일곱'];

export function frequencyValue(text:string):number|undefined {
  const q=compact(text).replace(available,'').replace(ending,'');
  const match=/^(?:(?:일주일|한주|매주|주당|주)(?:에|에는)?)?([1-7]|한|두|세|네|다섯|여섯|일곱)(?:회|번)(?:씩|만)?$/.exec(q);
  if(match)return Number(match[1]) || counts.indexOf(match[1])+1;
}

const separator=/(?:[,，·]|이?랑|와|과|및|하고)/;
const flexible=/^요일(?:은|이)?(?:상관없(?:음|어요|습니다)|무관|아무때나가능해요)$/;
export function weekdayValues(text:string):number[]|undefined {
  const q=compact(text).replace(/^(?:가능한)?요일[은이]?/,'').replace(available,'').replace(ending,'');
  if(/^주말만?$/.test(q))return [6,7];
  if(/^평일만?$/.test(q))return [1,2,3,4,5];
  const parts=q.replace(/(?:에|에는|만)$/,'').split(separator);
  if(!parts.every(part=>/^(?:[월화수목금토일](?:요일)?)+$/.test(part)))return;
  const days=[...parts.join('').replace(/요일/g,'')].map(day=>weekdayNames.findIndex(name=>day===name)+1);
  if(new Set(days).size===days.length)return days.sort((a,b)=>a-b);
}

// The editor's 자전거 means a stationary bike. A generic bicycle and
// unspecified gym equipment provide no evidence for a specific tool.
const gear=new Map([
  ['맨몸','맨몸'],['의자','의자'],['매트','매트'],['고정식자전거','자전거'],
  ['밴드','밴드'],['저항밴드','밴드'],['덤벨','덤벨'],['바벨','바벨'],
  ['스텝박스','스텝박스'],['메디슨볼','메디슨볼'],
]);
const noGear=/^(?:운동)?(?:장비|기구|도구)[는은이가]?(?:없음|없어요|없습니다|없이(?:도)?(?:운동)?(?:가능(?:해요|합니다)?|할수있어요|할수있습니다|해요|할게요|해볼게요|하고싶어요|할거예요|할거에요)?)$/;
export function equipmentValues(text:string):string[]|undefined {
  const q=compact(text);
  if(noGear.test(q) || /^(?:장비없이)?맨몸(?:으로)?만?(?:이요|요|이에요|입니다)?$/.test(q))return ['맨몸'];
  const items=q.replace(/^(?:운동)?(?:장비|기구|도구)[는은이가]?/,'')
    .replace(/(?:이|가|만)?(?:있어요|있습니다|있음)$/,'').replace(available,'').replace(ending,'').split(separator);
  const result:string[]=[];
  for(const item of items){
    const name=gear.get(item);
    if(!name || result.includes(name))return;
    result.push(name);
  }
  return result;
}

function single(text:string,asked?:PlanField):[PlanField,string]|undefined {
  const q=compact(text);
  // A statement of ownership identifies a tool, not its prescribed load.
  const owned=/^(?:집에|집에는|저는)?(?:\d+(?:\.\d+)?kg(?:짜리)?)?(아령|덤벨|바벨|밴드|매트|의자)(?:한쌍|한개|두개)?(?:이|가)?(?:있어요|있습니다|보유중이에요)$/i.exec(q);
  if(owned)return ['equipment',owned[1]==='아령'?'덤벨':owned[1]];
  const n=frequencyValue(q);
  if(n && (asked==='frequency' || q.includes('주')))return ['frequency','주 '+n+'회'];
  if(flexible.test(q))return ['weekdays','요일 상관없음'];
  // A bare weekend may be an answer about time of day in the main interview.
  if(asked!=='weekdays' && /^(?:평일|주말)(?!만)/.test(q))return;
  const days=weekdayValues(q);
  if(days && (asked==='weekdays' || days.length>1 || q.includes('요일')))
    return ['weekdays',days.map(day=>weekdayNames[day-1]).join('·')];
  if(noGear.test(q))return ['equipment','장비 없음'];
  const equipment=equipmentValues(q);
  if(equipment)return ['equipment',equipment.map(item=>item==='자전거'?'고정식 자전거':item).join('·')];
}

// Consume complete clauses only. If a qualifier or conflicting value remains,
// don't offer a partial interpretation of the statement for confirmation.
export function parsePlanAnswers(text:string,asked?:PlanField):Proposals {
  if(!text.trim() || text.length>QUESTION_LIMIT)return {};
  if(asked==='equipment' && /^(?:없음|없어요|없습니다)$/.test(compact(text)))return {equipment:'장비 없음'};
  const result:Proposals={};
  let rest=text.trim().replace(/가능하고/g,'가능,').replace(/있고/g,'있어요,')
    .replace(/이고|그리고/g,',').replace(/\s*[,，]+\s*/g,',');
  if(rest.endsWith(','))return {};
  while(rest){
    // Prefer a whole list (월, 수, 금 or 덤벨, 밴드) over its first item.
    const ends=[...rest.matchAll(/[,\s]+/g)].map(match=>match.index);
    let found=false;
    for(const end of [rest.length,...ends.reverse()]){
      const standalone=end===rest.length && !Object.keys(result).length;
      const context=standalone || (asked==='frequency' && result.weekdays?.includes('·')) ? asked : undefined;
      const item=single(rest.slice(0,end),context);
      if(!item)continue;
      const [field,value]=item;
      if(result[field])return {};
      result[field]=value;
      rest=rest.slice(end).replace(/^[,\s]+/,'');
      found=true;
      break;
    }
    if(!found)return {};
  }
  return result;
}
