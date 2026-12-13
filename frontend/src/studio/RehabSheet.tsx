import { useId, useState } from 'react';
import { directed, directedCards, roles, type OrderRole } from './rehabOrders';
import { createEntryId } from './entryId';
import { SideFields } from './SideFields';
import { everyday } from './everyday';
import { toolKeys } from './tools';
import { CARDS, type AllowedExercise, type Fact, type Rehab } from './model';
import { Field, ToolFields } from './EquipmentFields';
import { amounts, commonFields, commonGaps, directions, rowGuide } from './rehabGuide';
import './rehabSheet.css';

type Props = {
  rehab:Rehab;
  inventory:boolean;
  statuses:Record<Fact['status'],string>;
  changeRehab:(patch:Partial<Rehab>)=>void;
  editOrder:(index:number,patch:Partial<AllowedExercise>)=>void;
  selectAllowed:(index:number,exerciseId:string)=>void;
};
export function RehabSheet({rehab,inventory,statuses,changeRehab,editOrder,selectAllowed}:Props) {
  const prefix=useId();
  const id=(key:string,i?:number)=>prefix+'-'+(i??'common')+'-'+key;
  const [selected,setSelected]=useState<number|null>(null);
  const only=selected!==null && rehab.allowed[selected]?selected:null;
  const common=commonGaps(rehab);
  const rows=rehab.allowed.map(row=>rowGuide(row,inventory));
  const missing=rows.findIndex(row=>row.gaps.length>0);
  const directedIncluded=rehab.allowed.some(row=>directed(row.exerciseId));

  function jump(key:string,i?:number) {
    if (i!==undefined) setSelected(i);
    requestAnimationFrame(()=>{
      const target=document.getElementById(id(key,i)) ?? document.getElementById(id('exerciseId',i));
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:target?.tagName==='H4'?'start':'center'});
    });
  }
  function nextGap() {
    if (common.length) jump(common[0].key);
    else if (!rows.length) jump('add');
    else if (missing>=0) jump(rows[missing].gaps[0].key,missing);
    else jump('status');
  }
  const next=common[0]?.label ?? (!rows.length?'허용 운동 선택':missing>=0
    ?'운동 '+(missing+1)+' · '+rows[missing].gaps[0].label:'프로토콜 확인 상태');
  function text(key:keyof typeof commonFields) {
    return <Field label={commonFields[key]} inputId={id(key)} type={key==='confirmedAt'?'date':'text'}
      value={rehab[key]} onChange={v=>changeRehab({[key]:v})}/>;
  }
  return <div className="rehab-sheet">
    <nav aria-label="허용표 바로가기" className="rehab-nav">
      <button type="button" onClick={()=>jump('protocol')}>지시 출처</button>
      <button type="button" onClick={()=>jump('restrictions')}>제한·중단</button>
      <button type="button" onClick={()=>jump('orders')}>운동 {rows.length}개</button>
      <button type="button" onClick={()=>jump('status')}>대조 · {statuses[rehab.status]}</button>
    </nav>
    <button type="button" className="rehab-next" onClick={nextGap}>
      <span>다음 확인</span><strong>{next} →</strong>
    </button>
    <h4>지시 출처와 현재 상태</h4>
    <div className="rehab-pair">{text('protocol')}{text('version')}</div>
    {text('source')}
    <div className="rehab-pair">{text('stage')}{text('functionalStatus')}</div>
    <h4>적용 범위와 중단 기준</h4>
    {text('restrictions')}{text('progression')}
    <p>운동별 금지와 회차당 상한은 한 문장씩 구분해 적으세요. 허용표와 지시 원문이 일치하는지 직접 대조하세요.</p>
    <div className="rehab-pair">
      <Field inputId={id('maxSessionsPerWeek')} label="담당자가 허용한 주당 세션 상한" type="number" min={1} max={7} value={rehab.maxSessionsPerWeek??null}
        onChange={v=>changeRehab({maxSessionsPerWeek:v===''?null:Number(v)})}/>
      <Field inputId={id('sessionsPerWeek')} label="지시한 주당 구성 횟수" type="number" min={1} max={7} value={rehab.sessionsPerWeek??null}
        onChange={v=>changeRehab({sessionsPerWeek:v===''?null:Number(v)})}/>
    </div>
    {directedIncluded && <p>좌우를 구분하는 운동은 주당 구성 횟수와 장소별 장비가 필요합니다. 양쪽 지시는 두 행에 따로 기록하세요.</p>}
    <h4 tabIndex={-1} id={id('orders')}>허용 운동 {rows.length}개</h4>
    <p>선택 운동은 자동으로 넣지 않습니다. 운동 이름을 누르면 한 운동만 펼칩니다.</p>
    <div className="rehab-index">
      {rows.map(({title,dose,gaps},i)=><div className="rehab-link" key={i}>
        <button type="button" aria-pressed={only===i} onClick={()=>jump('exerciseId',i)}>
          <strong>{i+1}. {title}</strong>{dose && <span>{dose}</span>}
        </button>
        {gaps.length>0 && <button type="button" className="rehab-gap"
          onClick={()=>jump(gaps[0].key,i)}>운동 {i+1} 확인 · {gaps[0].label} →</button>}
      </div>)}
      {only!==null && <button type="button" onClick={()=>setSelected(null)}>전체 운동 펼치기</button>}
    </div>
    {rehab.allowed.map((row,i)=>{
      const task=directed(row.exerciseId);
      const standard=CARDS.find(c=>c.id===row.exerciseId);
      const card=task??standard;
      const repetitions=(row.kind??standard?.kind)==='resistance';
      const showReps=repetitions || row.sets!=null || row.reps!=null || row.maxSets!=null || row.maxReps!=null;
      const showTime=!repetitions || row.minutes!=null || row.maxMinutes!=null;
      const fid=(key:string)=>id(key,i);
      const update=(patch:Partial<AllowedExercise>)=>changeRehab({
        allowed:rehab.allowed.map((r,n)=>n===i?{...r,...patch}:r)
      });
      const gaps=rows[i].gaps;
      function number(key:keyof typeof amounts) {
        return <Field label={amounts[key]+' '+(i+1)} inputId={fid(key)} type="number" value={row[key]??null}
          onChange={v=>update({[key]:v===''?null:Number(v)})}/>;
      }
      return <fieldset className="order-fields" key={i} hidden={only!==null && only!==i}>
        <legend>허용 운동 {i+1}</legend>
        <div className="rehab-pair">
          <label className="studio-field"><span>운동 {i + 1}</span><select id={fid('exerciseId')} aria-label={`운동 ${i + 1}`} value={row.exerciseId} onChange={e => selectAllowed(i, e.target.value)}>
            <option value="" disabled>지시한 운동 선택…</option>
            <optgroup label="좌우 구분 · 담당자 지시 전용">{directedCards.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</optgroup>
            <optgroup label="기존 운동">{CARDS.filter(c=>!everyday(c.id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          </select></label>
          <label className="studio-field"><span>지시 구분 {i+1}</span><select id={fid('role')} aria-label={'지시 구분 '+(i+1)} value={row.role??''}
            onChange={e=>editOrder(i,{role:e.target.value as OrderRole,group:undefined})}>
            <option value="" disabled>필수·선택·택일 확인…</option>{Object.entries(roles).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        {row.role==='choice' && <><Field inputId={fid('group')} label={'택일 묶음 이름 '+(i+1)} value={row.group??''} onChange={group=>editOrder(i,{group})}/>
            <p>서로 교체하도록 허용된 같은 쪽·같은 목적의 운동에만 같은 이름을 적으세요.</p></>}
          {task && <>
            <div className="order-note"><strong>{task.name}</strong><p>{[task.equipment,task.support].filter(Boolean).join(' + ')} · {task.cue}</p>
              {!inventory && <p>기본 환경에서 장소별 장비 관리를 시작하세요.</p>}</div>
            <SideFields type="directed" inputId={key=>fid('side-'+key)} setup={task.setup} dose={row.sideDose} onChange={sideDose=>editOrder(i,{sideDose,variantConfirmed:false})}/>
            <label className="check-line"><input type="checkbox" id={fid('variantConfirmed')} checked={!!row.variantConfirmed} onChange={e=>editOrder(i,{variantConfirmed:e.target.checked})}/>
              {task.id==='r1-toes'?'수건에 추가 하중이 없음': '표시한 동작과 수행 조건이 지시와 일치함'}</label>
          </>}
          {inventory && CARDS.find(c=>c.id===row.exerciseId)?.equipment==='덤벨' && <div className="tool-setup">
            <strong>담당자가 허용한 덤벨 설정</strong>
            {(['unitKg','units'] as const).map(k=><Field key={k} inputId={fid(k)} type="number" label={(k==='unitKg'?'허용 개당 무게 (kg) ':'허용 사용 수량 ')+(i+1)}
              value={row[k]??null} step={k==='unitKg'?'any':1} onChange={v=>update({[k]:v===''?null:Number(v)})}/>)}
          </div>}
          {toolKeys(card?.equipment ?? '').length > 0 && <div className="tool-setup">
            <strong>담당자가 허용한 설정</strong>
            <ToolFields idFor={key=>fid('tool-'+key)} equipment={card!.equipment} tools={row.tools} prefix={`허용 ${i + 1} · `}
              onChange={tools => update({tools})} />
            <p>실제 허용표의 부하·중단 조건까지 입력하고 프로토콜 확인 상태를 다시 지정하세요.</p>
            {row.exerciseId === 'step-up' && <p>수행 지시에 방향·디딜 발·횟수 기준을, 부하에 체중부하 조건을 적으세요.</p>}
            {row.exerciseId === 'ball-squat' && <p>공을 가슴 앞에 들고 하는 동작만 다룹니다. 던지기는 포함하지 않습니다.</p>}
          </div>}
        {!task && standard && <>
          <h5>지시한 실행량과 휴식</h5>
          <div className="rehab-dose">{showReps && <>{number('sets')}{number('reps')}</>}{showTime && number('minutes')}{number('restSeconds')}</div>
          <div className="rehab-dose">{showReps && <>{number('maxSets')}{number('maxReps')}</>}{showTime && number('maxMinutes')}</div>
        </>}
        <h5>강도와 수행 조건</h5>
        {(Object.keys(directions) as (keyof typeof directions)[]).map(key=><Field
          key={key} label={directions[key]+' '+(i+1)} inputId={fid(key)} value={row[key]??null}
          onChange={v=>update({[key]:v})}/>)}
        {gaps.length>0 && <button type="button" className="rehab-gap"
          onClick={()=>jump(gaps[0].key,i)}>이 운동에서 확인 · {gaps[0].label} →</button>}
        <div className="rehab-actions">
          <button type="button" onClick={()=>jump('orders')}>허용표 목록</button>
          {i+1<rows.length && <button type="button" onClick={()=>jump('exerciseId',i+1)}>다음 운동 {i+2} →</button>}
          <button type="button" className="rehab-remove" onClick={()=>{
            changeRehab({allowed:rehab.allowed.filter((_,n)=>n!==i)});
            setSelected(null);
            jump('orders');
          }}>허용 운동 {i+1} 삭제</button>
        </div>
      </fieldset>;
    })}
    <button id={id('add')} type="button" className="rehab-add" onClick={()=>{
      changeRehab({allowed:[...rehab.allowed,{exerciseId:'',orderId:createEntryId(),intensity:'',instructions:''}]});
      if (only===null) requestAnimationFrame(()=>document.getElementById(id('exerciseId',rows.length))?.focus());
      else jump('exerciseId',rows.length);
    }}>허용 운동 추가</button>
    <h4>출처 대조와 확인</h4>
    <div className="rehab-pair">{text('confirmedBy')}{text('confirmedAt')}</div>
    <p>수정하면 확인 상태가 갱신됩니다. 출처와 대조해 상태를 직접 선택하세요. 운동 간 충돌은 계획 검토에서 확인합니다.</p>
    {(common.length>0 || !rows.length || missing>=0) && <button type="button" className="rehab-gap"
      onClick={nextGap}>다시 살펴볼 항목 · {next} →</button>}
    <label className="studio-field"><span>프로토콜 확인 상태</span>
      <select id={id('status')} aria-label="프로토콜 확인 상태" value={rehab.status}
        onChange={e=>changeRehab({status:e.target.value as Fact['status']})}>
        {Object.entries(statuses).map(([v,label])=><option value={v} key={v}>{label}</option>)}
      </select>
    </label>
  </div>;
}
