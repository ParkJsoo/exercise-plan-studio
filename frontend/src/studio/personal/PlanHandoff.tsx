import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Session } from '../bodyChat/session';
import type { Field } from '../bodyChat/fields';
import type { PersonalSeed } from './planBridge';

type Consultation=typeof import('../Studio');
type Setup={consultation:Consultation;seed:PersonalSeed};

export function PlanHandoff({session,hidden,includeBody,enter}:{
  session:Session;hidden:Field[];includeBody:boolean;enter:(screen:ReactElement)=>void;
}) {
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [setup,setSetup]=useState<Setup>();
  const dialog=useRef<HTMLDialogElement>(null);
  const token=useRef(0);
  useEffect(()=>()=>{token.current++;},[]);
  useEffect(()=>{
    if(!setup)return;
    const node=dialog.current!;
    node.showModal();
    node.querySelector('h2')?.focus();
    return ()=>node.close();
  },[setup]);
  async function prepare(){
    const request=++token.current;
    setLoading(true);
    setError('');
    try {
      const [{personalSeed},consultation]=await Promise.all([import('./planBridge'),import('../Studio')]);
      if(request!==token.current)return;
      setSetup({consultation,seed:personalSeed(session,hidden,includeBody)});
    } catch(e) {
      if(request===token.current)setError(e instanceof Error && e.message.match(/^[가-힣]/) ?
        e.message : '계획 도구를 열지 못했어요. 연결을 확인하고 다시 시도하세요.');
    } finally {if(request===token.current)setLoading(false);}
  }
  function back(){
    if(window.confirm('추가로 입력한 계획 조건을 닫고 공유 항목으로 돌아갈까요?'))setSetup(undefined);
  }
  if(session.phase!=='exercise' || session.pending || session.editing)return null;
  return <>
    <p>지금 전문가와 함께 있다면 이 화면을 보여 주세요. 다음 단계는 전문가가 진행해요. 혼자라면 내 요약으로 돌아가 상담을 저장해 두고 나중에 이어갈 수 있어요.</p>
    <button type="button" className="ph-primary" disabled={loading} onClick={prepare}>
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
