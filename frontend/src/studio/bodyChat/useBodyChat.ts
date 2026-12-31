import { useEffect, useRef, useState } from 'react';
import { canAskLocal, type Topic } from '../bodyAdvice';
import type { BodyMeasurement } from '../bodyMeasurement';
import { askNext } from '../visit/interview/client';
import type { Proposal } from '../visit/interview/types';
import type { Field } from './interview';
import { askLocal, followupRequest } from './client';
import { choose, initial, measurement, prepare, reply, resolve, skip } from './session';

export function useBodyChat() {
  const [session,setSession] = useState(initial);
  const [input,setInput] = useState('');
  const [status,setStatus] = useState('');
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
    setSession(old=>measurement(old,value));
  }
  async function submit(text:string, quick=false) {
    const question=text.trim();
    if (!question || pending.current || session.done) return;
    setStatus('');
    const plan=prepare(session,question);
    let choice: Topic | undefined;
    let proposal: Proposal | undefined;
    const request = ai && !quick ? followupRequest(session,plan) : null;
    if (request || !quick && ai && canAskLocal(question,plan.topic)) {
      const controller = new AbortController();
      pending.current=controller;
      setBusy(true);
      const timer = window.setTimeout(()=>controller.abort(),12000);
      try {
        if(request) proposal=await askNext(request,controller.signal);
        else choice=await askLocal(question,controller.signal);
        if (pending.current!==controller || controller.signal.aborted) return;
      } catch {
        if (pending.current!==controller) return;
        if (!request) {
          setStatus('로컬 AI가 질문을 처리하지 못했어요. 다시 보내거나 기본 안내로 물어보세요.');
          return;
        }
        setStatus('로컬 AI 응답을 확인하지 못해 기본 질문으로 이어갑니다.');
      } finally {
        clearTimeout(timer);
        if (pending.current===controller) { pending.current=null; setBusy(false); }
      }
    }
    if (!quick) setInput('');
    if (session.body && plan.revoke)
      setStatus('이전 수치 사용을 멈췄어요. 결과지 입력에서 정정한 값을 다시 확인해 주세요.');
    setSession(reply(session,plan,choice,proposal));
  }
  return {
    session,busy,ai,setAI,input,status,cancel,changeBody,
    type:(value:string)=>{setInput(value);setStatus('');},
    send:()=>submit(input),quick:(text:string)=>submit(text,true),
    select:(field:Field,value:string)=>setSession(old=>choose(old,field,value)),
    confirm:(accept:boolean)=>setSession(old=>resolve(old,accept)),
    skip:()=>setSession(skip),
    resume:()=>setSession(old=>({...old,done:false})),
  };
}
export type Chat = ReturnType<typeof useBodyChat>;
