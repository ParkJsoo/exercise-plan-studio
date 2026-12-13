import { useLayoutEffect, useRef } from 'react';
import { createEntryId } from './entryId';
import { loadWorkspace, WORKSPACE_STORAGE_KEY as legacy } from './storage';
import './workspacePicker.css';

export const newKey=()=>legacy+'.'+createEntryId();
export const workNumber=(key:string)=>key===legacy?'이전 저장본':key.slice(-8).toUpperCase();
export type WorkChoice={key:string; title:string; raw:string; invalid:boolean};

export function savedChoices(storage:Storage) {
  const choices:WorkChoice[]=[];
  for(let i=0;i<storage.length;i++) {
    const key=storage.key(i);
    if (!key || !(key===legacy || key.startsWith(legacy+'.'))) continue;
    const raw=storage.getItem(key);
    if(raw===null)continue;
    try {
      const saved=loadWorkspace(storage,key);
      if(saved)choices.push({key,raw,invalid:false,title:(saved.plan?.startDate??saved.setup.startDate)+
        ' 시작 · '+(saved.plan?'확정 '+saved.finals.length+'건':'준비 중 · 확정 '+saved.finals.length+'건')});
    } catch {
      choices.push({key,raw,invalid:true,title:'읽기 실패 · 저장 자료 확인 필요'});
    }
  }
  return choices.sort((a,b)=>b.title.localeCompare(a.title));
}

export function WorkspacePicker({choices,dirty,current,close,choose}:{
  choices:WorkChoice[];dirty:boolean;current:string;close:()=>void;choose:(choice?:WorkChoice)=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog ref={dialog} aria-labelledby="workspace-title" className="workspace-picker" onCancel={close}>
    <h2 id="workspace-title">{choices.length?'저장한 작업 선택':'새 회원으로 전환'}</h2>
    <p>현재 작업 {workNumber(current)} · {dirty?'전환하면 저장하지 않은 변경과 확인 전 자료가 사라집니다. 보관하려면 돌아가서 먼저 저장하세요.':'저장된 작업은 이 기기에 남습니다.'}</p>
    <button onClick={close}>현재 작업 유지</button>
    {choices.length ? choices.map(item=><button key={item.key} disabled={item.invalid} onClick={()=>choose(item)}>
      <strong>작업 {workNumber(item.key)}{current===item.key?' (현재)':''}</strong>
      <span>{item.title}</span><span>{item.invalid?'열 수 없음':dirty?'변경을 버리고 열기':'이 작업 열기'}</span>
    </button>) : <button className="primary" onClick={()=>choose()}>{dirty?'변경을 버리고 새 회원 시작':'빈 작업 열기'}</button>}
  </dialog>;
}
