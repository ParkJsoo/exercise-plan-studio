import { revealField } from './disclosure';
import { useLayoutEffect, useRef, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { factReady, seoulDate, type Fact, type Member } from './model';
import { unresolved } from './tools';
import './interview.css';

type Changes=(patch:Partial<Member>)=>void;
type Topic='information'|'health'|'restrictions';

export function Answer({label,value,options,write,linked,collapseSelection}:{
  label:string;value:string;options:string[];write:(value:string)=>void;linked?:boolean;collapseSelection?:boolean;
}) {
  // Keep the same textarea mounted while composing Korean or correcting a preset.
  const [expanded,setExpanded]=useState(false);
  const edit=useRef<HTMLTextAreaElement>(null);
  const presets=useRef<HTMLDivElement>(null);
  const preset=options.includes(value);
  // A custom answer may also contain notes or restrictions from the full record.
  const showOptions=!value || (preset && (!collapseSelection || expanded));
  return <div className="talk-row talk-entry" role="group" aria-label={label}>
    <strong>{label}</strong>
    <textarea ref={edit} aria-label={label+' 직접 기록'} placeholder="직접 입력" rows={1} value={value}
      onChange={e=>{setExpanded(false);write(e.target.value);}}/>
    {showOptions ? <div ref={presets} className="talk-examples">
      {options.map(answer=><button key={answer} type="button" aria-pressed={value===answer}
        onClick={event=>{
          write(value===answer?'':answer);
          if(collapseSelection){
            setExpanded(false);
            if(!event.detail)edit.current?.focus({preventScroll:true});
          }
        }}>{answer}</button>)}
    </div> : collapseSelection && preset && <button type="button" className="talk-more" aria-label={label+' 다시 선택'}
      onClick={()=>{
        setExpanded(true);
        requestAnimationFrame(()=>presets.current?.querySelector('button')?.focus({preventScroll:true}));
      }}>다시 선택</button>}
    {linked && <small>직접 수정하면 동작 목록과의 연결이 해제됩니다.</small>}
  </div>;
}

function blank(fact:Fact) {
  return fact.status==='unknown' && !fact.value && !fact.source && !fact.confirmedAt;
}

export function Interview({member,factual,change}:{member:Member;factual:Changes;change:Changes}) {
  const panel=useRef<HTMLElement>(null);
  const interview=useRef<HTMLDetailsElement>(null);
  const opened=useRef(false);
  const today=seoulDate();
  const source='회원 면담';
  const [answers,setAnswers]=useState<Partial<Record<Topic,Fact>>>({});
  function open(selector:string) {
    const field=panel.current?.closest('.member-editor')?.querySelector<HTMLElement>(selector);
    revealField(field);
    field?.focus({preventScroll:true});
    field?.scrollIntoView({block:'center'});
  }
  const info=member.information;
  const places=['집','헬스장','야외'];
  // Reconstruct a quick entry after opening a draft without treating other notes as a place.
  const prefix='운동 장소 · ';
  const place=info.value.startsWith(prefix)?info.value.slice(prefix.length):'';
  const basicNote='면담에서 나이·활동·운동 경험·가능 일정과 장비 확인';
  const localSource=info.source===source && info.confirmedAt===today;
  const recordedHere=localSource && (!!place || info.value===basicNote) && info.status==='unknown';
  const recordedPlace=localSource && !!place && info.status==='confirmed';
  const pendingPlace=!!place && info.status==='unknown' && !info.source && !info.confirmedAt;
  const topics=[
    ['information','기본 정보·환경','기본 정보와 운동 여건 확인',place?info.value:basicNote],
    ['health','현재 증상·건강 확인','현재 불편한 증상 없음 확인','현재 불편한 증상 없음'],
    ['restrictions','운동 제한','운동 제한 없음 확인',''],
  ] as const;
  const scheduleMissing=[
    !(member.age!=null && Number.isInteger(member.age) && member.age>=18 && member.age<=120) && '성인 나이',
    !(member.daysPerWeek!=null && Number.isInteger(member.daysPerWeek) && member.daysPerWeek>0 && member.daysPerWeek<=7) && '주당 횟수',
    !(member.minutes!=null && member.minutes>0 && member.minutes<=240) && '회당 시간',
  ].filter(Boolean);
  const missing=[
    ...scheduleMissing,
    unresolved(member.activity) && '평소 활동',unresolved(member.experience) && '운동 경험',
    !member.equipment.length && '장비'
  ].filter(Boolean);
  // Expose the next task once without moving focus or reopening a manually closed interview.
  useLayoutEffect(()=>{
    const group=interview.current;
    if(!group || opened.current || scheduleMissing.length) return;
    opened.current=true;
    if(!group.parentElement?.querySelector('.schedule-options details[open], .member-section[open]')) group.open=true;
  },[scheduleMissing.length]);
  return <details className="interview-fold" ref={interview}>
    <summary onClick={()=>{opened.current=true;}}>
      <strong><MessageSquareText aria-hidden="true"/>회원 면담</strong>
      <span>활동·경험·장소·장비</span>
    </summary>
    <section ref={panel} className="interview" aria-label="회원 면담">
    <Answer collapseSelection label="평소 활동" value={member.activity} options={['출퇴근 걷기','산책','규칙적인 운동 없음']}
      write={activity=>factual({activity})}/>
    <Answer collapseSelection label="운동 경험" value={member.experience} options={['운동 처음','맨몸 스쿼트 경험','웨이트 경험']}
      linked={member.experienceFromMovements} write={experience=>factual({experience,experienceFromMovements:false})}/>
    {(blank(info) || pendingPlace || recordedHere || recordedPlace || answers.information===info) &&
      <Answer collapseSelection label="운동 장소" value={place} options={places} write={name=>{
        change({information:{status:'unknown',source:'',confirmedAt:'',value:name?prefix+name:''}});
      }}/>}
    <div className="talk-row" role="group" aria-label="사용할 장비">
      <strong>사용할 장비</strong>
      {!member.inventory && ['맨몸','의자','매트'].map(item=>{
        const has=member.equipment.includes(item);
        return <button key={item} type="button" aria-pressed={has}
          onClick={()=>factual({equipment:has?member.equipment.filter(e=>e!==item):[...member.equipment,item]})}>{item}</button>;
      })}
      <button type="button" className="talk-more" onClick={()=>open('#intake-gear')}>{member.inventory?'장소별 장비':'다른 장비'}</button>
      {!member.inventory && <span>{member.equipment.filter(e=>!['맨몸','의자','매트'].includes(e)).join(' · ')}</span>}
    </div>
    <div className="talk-confirm">
      <div className="talk-origin"><strong>면담 확인</strong><span>회원 면담 · {today}</span></div>
      {topics.map(([key,label,prompt,value])=>{
        const fact=member[key];
        const own=answers[key] && fact===answers[key];
        const reconfirm=key==='information' && (pendingPlace || recordedHere);
        const target='select[aria-label="확인 상태 · '+label+'"]';
        const record=key==='information'?'#member-information':'input[aria-label="내용 · '+label+'"]';
        if(!blank(fact) && !own && !reconfirm) return <div key={key} role="group" aria-label={label+' 면담'}>
          <strong>{label}</strong>
          <button type="button" className="talk-more" onClick={()=>open(target)}>
            {fact.status==='conflict'?'상충 기록 확인':factReady(fact,key!=='information')?'기록 보기':'이어서 기록'}
          </button>
        </div>;
        const waiting=key==='information' && !own && missing.length>0;
        return <div key={key} role="group" aria-label={label+' 면담'} data-interview-check={key} tabIndex={-1}>
          <button type="button" className="talk-answer" data-basic={key==='information'} aria-pressed={!!own}
            disabled={waiting}
            onClick={()=>{
              const entry:Fact=own?{status:'unknown',value:key==='information' && place?info.value:'',source:'',confirmedAt:''}:
                {status:key==='restrictions'?'not_applicable':'confirmed',value,source,confirmedAt:seoulDate()};
              setAnswers({...answers,[key]:own?undefined:entry});
              change({[key]:entry});
            }}>{waiting && missing.length<=2?'먼저 입력 · '+missing.join(', '):prompt}</button>
          <button type="button" className="talk-more" onClick={()=>open(own?target:record)}>
            {own?'기록 보기':key==='information'?'환경 기록':key==='health'?'증상 기록':'제한 기록'}
          </button>
        </div>;
      })}
    </div>
    </section>
  </details>;
}
