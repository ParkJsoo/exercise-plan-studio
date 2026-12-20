import type { VaultAccess } from './vault';
import { useVault } from './VaultProvider';
import { GOAL_LABELS } from './model';
import { readVisit,visitPrefix } from './visitStorage';
import { useLayoutEffect, useRef, useState } from 'react';
import { createEntryId } from './entryId';
import { loadWorkspace, WORKSPACE_STORAGE_KEY as legacy } from './storage';
import './workspacePicker.css';

export const newKey=()=>legacy+'.'+createEntryId();
export const workNumber=(key:string)=>key===legacy?'이전 저장본':key.slice(-8).toUpperCase();
export type WorkChoice={key:string; title:string; raw:string; invalid:boolean};

export async function savedChoices(db:VaultAccess) {
  const choices:WorkChoice[]=[];
  for(const key of db.planKeys()) {
    try {
      const {raw,token}=await db.read(key);
      const saved=loadWorkspace({getItem:()=>raw},key);
      if(saved&&token)choices.push({key,raw:token,invalid:false,title:(saved.plan?.startDate??saved.setup.startDate)+
        ' 시작 · '+(saved.plan?'확정 '+saved.finals.length+'건':'준비 중 · 확정 '+saved.finals.length+'건')+' · '+GOAL_LABELS[saved.plan?.goal??saved.member.goal]});
    } catch {
      choices.push({key,raw:'',invalid:true,title:'읽기 실패 · 저장 자료 확인 필요'});
    }
  }
  return choices.sort((a,b)=>b.title.localeCompare(a.title));
}

export async function visitChoices(db:VaultAccess) {
  const choices:WorkChoice[]=[];
  for(const key of db.allKeys().filter(k=>k.startsWith(visitPrefix))) {
    try {
      const {raw,token}=await db.read(key);
      const {value}=readVisit({getItem:()=>raw},key.slice(visitPrefix.length));
      const pending=value.entries.filter(entry=>!entry.receipt).length;
      const latest=value.entries.at(-1)?.final;
      const history=pending?'미전달 '+pending+'건':'전달 확인';
      const status=value.handoffAt?'중단·인계':value.draft.handoff.active?'현장 대응 중 · 인계 대기':
        !latest?'작성 중':latest.revision===value.draft.revision?history:'작성 중 · 이전 판 '+history;
      choices.push({key,raw:token!,invalid:false,title:value.draft.date+' · '+status+' · '+value.draft.reason.slice(0,60)});
    } catch {
      choices.push({key,raw:'',invalid:true,title:'읽기 실패 · 저장 자료 확인 필요'});
    }
  }
  return choices.sort((a,b)=>b.title.localeCompare(a.title));
}

export function RecordList({choices,current,visit=false,open,refresh,discard=false}:{
  choices:WorkChoice[]; current:string; visit?:boolean; open:(choice:WorkChoice, button:HTMLButtonElement)=>void;
  refresh:(items:WorkChoice[])=>void; discard?:boolean;
}) {
  const vault=useVault();
  const [query,search]=useState('');
  const [pending,confirm]=useState<WorkChoice>();
  const [error,fail]=useState('');
  const number=(key:string)=>visit?key.slice(visitPrefix.length,visitPrefix.length+8):workNumber(key);
  const matching=choices.filter(item=>(number(item.key)+' '+item.title).toLowerCase().includes(query.trim().toLowerCase()));
  function remove(item:WorkChoice) {
    if(item.key===current || item.invalid)return;
    void vault.run(db=>{
      db.remove(item.key,item.raw);
      confirm(undefined);
      refresh(choices.filter(row=>row!==item));
    },fail);
  }
  return <div className="record-list">
    <label>저장본 검색<input type="search" value={query} autoComplete="off"
      placeholder={visit?'번호, 날짜, 방문 이유, 미전달':'번호, 날짜, 목표, 준비 중'}
      onChange={e=>{search(e.target.value);confirm(undefined);fail('');}}/></label>
    <p>{matching.length}건 / 전체 {choices.length}건</p>
    {!matching.length && <p>일치하는 저장본이 없습니다.</p>}
    {error && <p role="alert">{error}</p>}
    {matching.map(item=><div className="record-line" key={item.key}>
      <button disabled={item.invalid} onClick={event=>open(item,event.currentTarget)}>
        <strong>{visit?'보관 번호 ':'작업 '}{number(item.key)}{current===item.key?' (현재)':''}</strong>
        <span>{item.title}</span><span>{item.invalid?'열 수 없음':visit?'열기':discard?'변경을 버리고 열기':'이 작업 열기'}</span>
      </button>
      {item.key!==current && item.raw.startsWith('EPSL1.') && (pending===item?<div className="record-confirm">
        <p>이 저장본의 초안과 확정 이력까지 삭제합니다. 백업 없이는 복구할 수 없습니다.</p>
        <button onClick={()=>confirm(undefined)}>취소</button>
        <button onClick={()=>remove(item)}>저장본 영구 삭제</button>
      </div>:<button aria-label={number(item.key)+' 삭제'} onClick={()=>{confirm(item);fail('');}}>삭제</button>)}
    </div>)}
  </div>;
}

export function WorkspacePicker({choices,dirty,current,close,choose,refresh,save,bodyPending}:{
  save?:()=>void;bodyPending:boolean;refresh:(items:WorkChoice[])=>void;choices:WorkChoice[];dirty:boolean;current:string;close:()=>void;choose:(choice?:WorkChoice)=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog ref={dialog} aria-labelledby="workspace-title" className="workspace-picker" onCancel={close}>
    <h2 id="workspace-title">{choices.length?'저장한 작업 선택':'새 회원으로 전환'}</h2>
    <p>{dirty?'전환하면 저장하지 않은 변경이 사라집니다.':'저장한 작업은 이 기기에 남습니다.'}
      {!choices.length && ' 새 작업에는 회원 정보를 가져오지 않습니다.'}</p>
    {bodyPending && <p>체성분 원본과 확인 전 입력은 저장에서 제외됩니다.</p>}
    <button className={dirty && !save?'primary':undefined} onClick={close}>현재 작업 유지</button>
    {save && <button className="primary" onClick={save}>현재 계획 먼저 저장</button>}
    {choices.length ? <RecordList choices={choices} current={current} discard={dirty} open={choose} refresh={refresh}/> : <button className={dirty?'discard-action':'primary'} onClick={()=>choose()}>{dirty?'변경을 버리고 새 회원 시작':'빈 작업 열기'}</button>}
  </dialog>;
}
