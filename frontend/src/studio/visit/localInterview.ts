import { interviewQuotes, parseTranscript, privateInterview } from './transcript';

export function combineInterview(text:string, raw:unknown){
  const ambiguous=new Set<keyof ReturnType<typeof parseTranscript>>();
  const base=parseTranscript(text,ambiguous);
  const extra=interviewQuotes(text,raw);
  for(const key of ambiguous) delete extra[key];
  if(!base.walkMinutes && !extra.walkMinutes) delete extra.when;
  if(!base.minutes && extra.minutes && Number(extra.minutes)<Number(base.walkMinutes ?? extra.walkMinutes))
    delete extra.minutes;
  const added=Object.keys(extra).filter(k=>!(k in base));
  return {values:{...extra,...base},added};
}

export async function askLocal(text:string, signal:AbortSignal){
  if(privateInterview(text)) throw new Error('이름, 연락처, 내부 기록을 빼고 다시 시도하세요.');
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)) throw new Error('로컬 전용');
  const response=await fetch('/api/v1/consultation/excerpts',{
    method:'POST',signal,cache:'no-store',redirect:'error',credentials:'omit',
    headers:{'Content-Type':'text/plain','X-Studio-Local':'1'},body:text,
  });
  if(response.status===422) throw new Error('이름, 연락처, 내부 기록을 빼고 다시 시도하세요.');
  if(response.status===429) throw new Error('다른 메모를 처리 중입니다. 잠시 후 다시 시도하세요.');
  if(!response.ok) throw new Error('연결 실패');
  const {quotes}=await response.json();
  return combineInterview(text,quotes);
}
