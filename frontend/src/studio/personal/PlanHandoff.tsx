import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Session } from '../bodyChat/session';
import type { Field } from '../bodyChat/fields';
import type { PersonalSeed } from './planBridge';

type Consultation=typeof import('../Studio');
type Setup={consultation:Consultation;seed:PersonalSeed};

export function PlanHandoff({session,hidden,includeBody,enter,autoStart}:{
  autoStart:boolean;session:Session;hidden:Field[];includeBody:boolean;enter:(screen:ReactElement)=>void;
}) {
  const [loading,setLoading]=useState(autoStart);
  const [error,setError]=useState('');
  const [setup,setSetup]=useState<Setup>();
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!setup)return;
    const node=dialog.current!;
    node.showModal();
    node.querySelector('h2')?.focus();
    return ()=>node.close();
  },[setup]);
  useEffect(()=>{
    if(!loading)return;
    let active=true;
    setError('');
    Promise.all([import('./planBridge'),import('../Studio')]).then(([{personalSeed},consultation])=>{
      if(active)setSetup({consultation,seed:personalSeed(session,hidden,includeBody)});
    }).catch(e=>{
      if(active)setError(e instanceof Error && e.message.match(/^[가-힣]/) ?
        e.message : '계획 도구를 열지 못했어요. 연결을 확인하고 다시 시도하세요.');
    }).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[loading,session,hidden,includeBody]);
  function back(){
    if(window.confirm('추가로 입력한 계획 조건을 닫고 공유 항목으로 돌아갈까요?'))setSetup(undefined);
  }
  if(session.phase!=='exercise' || session.pending || session.editing)return null;
  return <>
    {!autoStart && <p>다음 단계는 전문가가 진행해요. 혼자라면 내 요약에서 저장하고 나중에 이어갈 수 있어요.</p>}
    <button type="button" className="ph-primary" disabled={loading} onClick={()=>setLoading(true)}>
      {loading?'계획 도구를 여는 중…':'전문가와 운동계획 준비'}
    </button>
    {error && <p role="alert">{error}</p>}
    {setup && <dialog ref={dialog} className="ph-plan" aria-label="운동 조건 확인"
      onCancel={event=>{event.preventDefault();event.stopPropagation();back();}}>
      <setup.consultation.PersonalPlanSetup seed={setup.seed} back={back}
        open={draft=>enter(<setup.consultation.Studio personalDraft={draft}/>)}/>
    </dialog>}
  </>;
}
