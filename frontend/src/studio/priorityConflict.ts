import { briefMinutes } from './impactTotals';
import type { Priority, PriorityFacts } from './priorityAnswers';

type Line={label:string;text:string};
type Reply={confirmed?:Requirement[];preferred?:Requirement[];unmet?:Requirement[];focus:undefined;lines:Line[];matches:number[];followUp?:FollowUp};
export type FollowUp={prompts:string[];placeholder:string;respond:(input:string)=>Reply};
export type Requirement={key:Priority;must:string;required:number};
type Rule=Requirement & {name:string;aliases:string[];prefer:string;values:number[]};
type Decisions={required:Rule[];flexible:Rule[]};
const epsilon=1e-9;
const compact=(s:string)=>s.normalize('NFKC').replace(/\s/g,'').replace(/[.!。]+$/,'');
const cancel='조정 취소';
const reset='필수 조건 다시 선택';
const confirm='이 조건으로 다시 비교';
const list=(a:string[])=>a.join(' · ') || '없음';

function rule(topic:Priority,facts:PriorityFacts):Rule{
  // Required amounts mean the original amount, not the largest surviving cut.
  // Relative criteria use the best value across the original comparison.
  const values=(key:Priority)=>facts.rows.map(row=>row.score[key]!);
  const compare=(name:string,aliases:string[],must:string,prefer:string,key:Priority,required?:number)=>{
    const scores=values(key);
    return {key,name,aliases:[name,...aliases].map(compact),must,prefer,values:scores,required:required??Math.max(...scores)};
  };
  switch(topic){
    case 'sets':case 'keepSets':
      return compare('세트 수',['세트','저항운동','근력운동'],requiredVolume('keepSets',facts.original!).must,'세트 수 최대한 유지','sets',facts.original!.sets);
    case 'aerobic':case 'keepAerobic':
      return compare('유산소 시간',['유산소','유산소 운동'],requiredVolume('keepAerobic',facts.original!).must,'유산소 시간 최대한 유지','aerobic',facts.original!.aerobicMinutes);
    case 'shortest':return compare('최단 시간',['회차 시간','전체 시간','가장 짧은 회차'],`회차 ${briefMinutes(-Math.max(...values(topic)))} 이내`,'가급적 짧은 회차',topic);
    case 'moves':return compare('이동 회차 수',['옮길 회차 수','회차 수'],`최대 ${-Math.max(...values(topic))}회차 이동`,'가급적 적은 회차 이동',topic);
    case 'distance':return compare('이동 일수',['이동 일수 합','날짜 차이'],`날짜 이동 합계 ${-Math.max(...values(topic))}일 이내`,'가급적 짧은 날짜 이동',topic);
    default:{
      const name=topic==='same'?'기존 장비':topic==='bodyweight'?'맨몸':topic.slice(5);
      return compare(name,topic==='same'?['같은 장비']:[],name+' 사용',name+' 선호',topic,1);
    }
  }
}

function requirement({key,must,required}:Requirement):Requirement{
  return {key,must,required};
}

export function requiredVolume(topic:'keepSets'|'keepAerobic',original:NonNullable<PriorityFacts['original']>):Requirement{
  return topic==='keepSets'
    ?{key:'sets',required:original.sets,must:`기존 ${original.sets}세트 유지`}
    :{key:'aerobic',required:original.aerobicMinutes,must:`기존 유산소 ${briefMinutes(original.aerobicMinutes)} 유지`};
}

export function explicitLimit(text:string,facts:PriorityFacts,topic?:Priority){
  if(!topic || !facts.rows.length || facts.rows.some(row=>row.score[topic]==null))return;
  const q=compact(text);
  const names={moves:'(?:옮길|이동)회차수',distance:'(?:날짜)?이동일수(?:합|합계)?',shortest:'(?:최단시간|가장짧은회차)'};
  if(topic!=='moves' && topic!=='distance' && topic!=='shortest')return;
  const name=names[topic]+(topic==='shortest'?'':'최소');
  if(new RegExp('^'+name+'(?:은|는|이|가)?필수(?:야|예요|에요|입니다)?$').test(q))
    return requirement(rule(topic,facts));
}

function compareAgain(facts:PriorityFacts,{required,flexible}:Decisions):Reply{
  const eligible=facts.rows.map((_,i)=>i).filter(i=>required.every(r=>Math.abs(r.values[i]-r.required)<epsilon));
  // Never trade away a requirement or invent weights among multiple preferences.
  const matches=eligible.filter(i=>!eligible.some(j=>
    flexible.every(r=>r.values[j]>=r.values[i]-epsilon) && flexible.some(r=>r.values[j]>r.values[i]+epsilon)));
  const lines:Line[]=[{label:'다시 비교한 결과',text:matches.length?
    `현재 후보 ${facts.rows.length}개 중 ${eligible.length}개가 필수 조건을 지켜요. `+
    (matches.length<eligible.length?'그중 양보 가능한 조건도 더 잘 맞는 후보를 추렸어요. ':'')+
    (matches.length>1?'한 후보로 좁혀지지 않아 함께 보여 드려요.':''):
    '필수 조건을 모두 지키는 후보가 없어요. 현재 계획은 그대로예요.'}];
  lines.push({label:'필수 조건',text:list(required.map(r=>r.must))});
  for(const i of matches){
    const row=facts.rows[i];
    const missed=flexible.filter(r=>Math.abs(r.values[i]-r.required)>=epsilon);
    lines.push({label:'후보 '+(i+1),text:[row.text+'.',row.cost?'기존보다 '+row.cost+' 감소.':'',
      missed.length?'충족하지 못한 선호 · '+list(missed.map(r=>r.must)):''].filter(Boolean).join(' ')});
  }
  if(matches.length)lines.push({label:'적용 전 확인',text:facts.caution});
  return {focus:undefined,lines,matches,confirmed:matches.length?required.map(requirement):undefined,unmet:matches.length?undefined:required.map(requirement),preferred:flexible.map(requirement)};
}

export function startConflict(facts:PriorityFacts,topics:Priority[]):Reply{
  const rules=topics.map(t=>rule(t,facts));
  const all=rules.length===2?'둘 다 필수':'모두 필수';
  const start:Decisions={required:[],flexible:[]};
  function ask(decisions:Decisions,unclear=false):Reply{
    const {required,flexible}=decisions;
    const next=rules.find(r=>!required.includes(r) && !flexible.includes(r));
    const first=!required.length;
    const lines:Line[]=[];
    let prompts:string[],placeholder:string;
    if(unclear)lines.push({label:'답변 확인',text:first?
      '조건을 확정하지 않았어요. 필수 조건부터 다시 골라 주세요.':'양보 여부를 확인하지 못했어요. 아래 선택지에서 골라 주세요.'});
    if(first){
      lines.push({label:'꼭 지킬 조건은 무엇인가요?',text:list(rules.map(r=>r.must))+
        ' 중에서 먼저 하나를 골라 주세요. 나머지 조건도 차례로 확인할게요.'});
      prompts=[...rules.map(r=>r.name+' 필수'),all,cancel];
      placeholder=rules[0].name+' 필수';
    }else if(next){
      lines.push({label:'필수 조건',text:list(required.map(r=>r.must))});
      lines.push({label:next.must+'도 필수인가요?',text:'양보할 수 있다면 필수 조건을 지키는 후보 중에서 이 조건에 더 가까운 쪽을 찾아볼게요.'});
      prompts=[next.name+' 양보 가능',next.name+'도 필수',reset,cancel];
      placeholder=next.name+' 양보 가능';
    }else{
      lines.push({label:'필수 조건',text:list(required.map(r=>r.must))},
        {label:'양보 가능',text:list(flexible.map(r=>r.prefer))},
        {label:'이 조건으로 다시 비교할까요?',text:'기존 제한과 입력값을 유지하고 지금 보이는 후보만 비교해요. 계획은 바뀌지 않아요.'});
      prompts=[confirm,reset,cancel];
      placeholder=confirm;
    }
    const respond=(input:string):Reply=>{
      const q=compact(input);
      if([compact(cancel),'취소','그만','그만할게요'].includes(q))return {focus:undefined,matches:[],
        lines:[{label:'조정 취소',text:'현재 계획과 비교 조건을 그대로 두었어요. 우선순위를 다시 물어보세요.'}]};
      if([compact(reset),'다시선택','처음부터'].includes(q))return ask(start);
      if(!next)return [compact(confirm),'다시비교','다시비교해줘','다시비교해주세요'].includes(q)?
        compareAgain(facts,decisions):ask(start,true);
      if(q===compact(all) || q==='모두필수')return ask({required:rules,flexible:[]});
      // Only whole, affirmative responses advance consent. No model output,
      // partial match, negation or bare “yes” can relax a condition.
      for(const r of first?rules:[next]){
        for(const alias of r.aliases){
          if(!q.startsWith(alias))continue;
          const tail=q.slice(alias.length).replace(/^(은|는|이|가|을|를|도)/,'');
          if(/^(?:꼭|반드시)?(?:필수(?:야|예요|에요|입니다|로|로할게요)?|유지(?:할게요|해야해요|해야해|하고싶어요|하고싶어)?|지킬게요|지켜야해요|지켜줘|지키고싶어요)$/.test(tail) || (first && !tail))
            return ask({required:[...required,r],flexible});
          if(!first && /^(?:양보(?:가능|가능해|가능해요|할게|할게요|할수있어|할수있어요)?|조정가능|줄어도돼|줄어도돼요)$/.test(tail))
            return ask({required,flexible:[...flexible,r]});
        }
      }
      if(!first && ['양보가능','양보할게요','양보할게'].includes(q))return ask({required,flexible:[...flexible,next]});
      if(!first && ['필수','필수예요','필수야'].includes(q))return ask({required:[...required,next],flexible});
      return ask(flexible.length?start:decisions,true);
    };
    return {focus:undefined,lines,matches:[],followUp:{prompts,placeholder,respond}};
  }
  return ask(start);
}
