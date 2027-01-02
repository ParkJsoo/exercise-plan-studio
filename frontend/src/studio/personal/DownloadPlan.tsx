import { useLayoutEffect, useRef, useState } from 'react';
import { confirmDose } from './exerciseText';
import { seoulDate } from '../dates';
import type { Plan } from '../plan/types';

export function DownloadPlan({plan,today}:{plan:Plan;today:string}) {
  const active=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useLayoutEffect(()=>{
    setBusy(false);
    setError('');
    return ()=>{ active.current?.abort(); active.current=null; };
  },[plan,today]);

  async function download(){
    if(active.current || !confirmDose(plan))return;
    const request=new AbortController();
    active.current=request;
    setBusy(true);
    setError('');
    try {
      const {preparePlanPdf}=await import('../handoutPdf');
      request.signal.throwIfAborted();
      const blob=await preparePlanPdf(plan,request.signal);
      request.signal.throwIfAborted();
      if(today!==seoulDate()){
        setError('날짜가 바뀌었어요. 오늘 상태를 다시 확인해 주세요.');
        return;
      }
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download='내운동계획_'+plan.startDate+'.pdf';
      try { link.click(); }
      finally { setTimeout(()=>URL.revokeObjectURL(link.href),60000); }
    } catch {
      if(!request.signal.aborted)setError('PDF를 만들지 못했어요. 연결을 확인하고 다시 시도하세요.');
    } finally {
      if(active.current===request){active.current=null;setBusy(false);}
    }
  }
  return <div className="pw-download">
    <button type="button" onClick={download} disabled={busy}>{busy?'PDF 만드는 중…':'내 계획 PDF 받기'}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
