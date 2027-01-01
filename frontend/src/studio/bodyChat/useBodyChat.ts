import { useEffect, useRef, useState } from 'react';
import type { BodyMeasurement } from '../bodyMeasurement';
import { blockedTurn } from '../personal/planLimits';
import { quantityDraft } from './answerContext';
import type { Field } from './interview';
import { assistanceRequest } from './client';
import { type Assistance, type Retry, choose, exclude, initial, measurement, prepare, reply, resolve, respond, skip } from './session';

export function useBodyChat(seed=initial,prompt?:string) {
  // Home suggestions use the same local path as a quick reply, only on entry.
  const [session,setSession] = useState(()=>prompt?.trim() ? reply(seed,prepare(seed,prompt.trim())) : seed);
  const [input,setInput] = useState('');
  const [status,setStatus] = useState('');
  const [retry,setRetry] = useState<{target:Retry;message:string;question:string;recorded:boolean}>();
  const [busy,setBusy] = useState(false);
  const [ai,setAI] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(()=>()=>{ pending.current?.abort(); pending.current=null; },[]);
  function cancel() {
    pending.current?.abort();
    pending.current=null;
    setBusy(false);
    setStatus('대기를 중단했어요. 입력한 질문은 그대로 두었어요.');
  }
  function changeBody(value: BodyMeasurement | null) {
    if (pending.current) cancel();
    setStatus('');
    setRetry(undefined);
    setSession(old=>measurement(old,value));
  }
  async function submit(text:string, quick=false) {
    const question=text.trim();
    if (!question || (!quick && input.length>160) || pending.current || session.done) return;
    setStatus('');
    setRetry(undefined);
    const plan=prepare(session,question);
    let assistance: Assistance | undefined;
    const request = ai && !quick ? assistanceRequest(session,plan) : null;
    if (request) {
      const controller = new AbortController();
      pending.current=controller;
      setBusy(true);
      const timer = window.setTimeout(()=>controller.abort(),12000);
      try {
        assistance=await request.run(controller.signal);
        if (pending.current!==controller || controller.signal.aborted) return;
      } catch {
        if (pending.current!==controller) return;
        if (request.kind==='explanation') {
          setStatus('로컬 AI가 질문을 처리하지 못했어요. 다시 보내거나 기본 안내로 물어보세요.');
          return;
        }
        setStatus('로컬 AI 응답을 확인하지 못해 기본 질문으로 이어갑니다.');
      } finally {
        clearTimeout(timer);
        if (pending.current===controller) { pending.current=null; setBusy(false); }
      }
    }
    const {session:result,retry:again}=respond(session,plan,assistance);
    if(!quick && again){
      // Invalid drafts stay in the form. Preserve limits for the planner,
      // even if compatible with today's answers, in case of a later edit.
      const recorded=blockedTurn(question,{});
      setRetry({target:again,question,message:result.turns.at(-1)!.answer,recorded});
      if(!recorded)return;
    }else if(!quick)setInput('');
    if (session.body && plan.revoke)
      setStatus('이전 수치 사용을 멈췄어요. 결과지 입력에서 정정한 값을 다시 확인해 주세요.');
    setSession(result);
  }
  function clearRetry(replacingTime=false){
    if(retry || (replacingTime && quantityDraft(input))){
      setRetry(undefined);
      setStatus('');
      setInput('');
    }
  }
  return {
    session,busy,ai,setAI,input,status,retry,cancel,changeBody,
    type:(value:string)=>{setInput(value);setStatus('');setRetry(undefined);},
    send:()=>submit(input),quick:(text:string)=>submit(text,true),
    select:(field:Field,value:string)=>{clearRetry(field==='minutes' && !!value);setSession(old=>choose(old,field,value));},
    exclude:(field:Field)=>{clearRetry();setSession(old=>exclude(old,field));},
    confirm:(accept:boolean,field?:Field)=>{clearRetry();setSession(old=>resolve(old,accept,field));},
    skip:()=>{clearRetry();setSession(skip);},
    hold:(question:string)=>setSession(old=>({...old,phase:'held',done:false,
      turns:[...old.turns,{topic:'safety',method:'기본 안내',question,answer:'운동계획을 보류했어요. 불편과 제한을 전문가와 먼저 확인하세요.'}]})),
    resume:()=>setSession(old=>({...old,done:false})),
  };
}
export type Chat = ReturnType<typeof useBodyChat>;
