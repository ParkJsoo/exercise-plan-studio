import { useEffect, useRef, useState } from 'react';
import { LockKeyhole, BookOpen } from 'lucide-react';
import type { Session } from '../bodyChat/session';
import { MeasurementComparison } from './MeasurementComparison';
import { PasswordForm, Summary } from './SaveSummary';
import { hasRecords, readRecords, removeRecord, type RecordEntry, storageKey } from './records';

const sections={
  '내 체성분':{start:'measure',action:'결과지 입력',view:'body',description:'직접 저장한 측정일별 수치와 단위를 확인하세요.'},
  '내 운동':{start:'exercise',action:'운동 상담 시작',view:'exercise',description:'저장한 개인 계획을 열거나 상담을 이어가세요.'},
  '상담 기록':{start:'question',action:'새 상담 시작',view:'all',description:'이 브라우저에 직접 저장한 상담을 다시 열거나 삭제할 수 있어요.'},
} as const;
export type Collection=keyof typeof sections;

export function Library({screen,open}:{
  screen:Collection;open:(props:{start?:'question'|'exercise'|'measure';initial?:Session;initialWeek?:RecordEntry['week']})=>void;
}) {
  const {start,action,view,description}=sections[screen];
  const [entries,setEntries]=useState<RecordEntry[]>();
  const [deleting,setDeleting]=useState<string>();
  const [removing,setRemoving]=useState(false);
  const generation=useRef(0);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    function lock() {
      setEntries(undefined);
      setDeleting(undefined);
      setRevision(++generation.current);
    }
    function storage(e:StorageEvent){if(e.key===storageKey || !e.key)lock();}
    window.addEventListener('storage',storage);
    window.addEventListener('pagehide',lock);

    return ()=>{
      window.removeEventListener('storage',storage);
      window.removeEventListener('pagehide',lock);
    };
  },[]);
  const visible=entries?.filter(({session})=>view==='all' || (view==='body' ? session.body : session.phase!=='questions'));
  if(view==='body')visible?.sort((a,b)=>b.session.body!.measuredOn.localeCompare(a.session.body!.measuredOn));
  return <section className="ph-library">
    <p>{description}</p>
    <div className="ph-row">
      <button className="ph-primary" onClick={()=>open({start})}>{action}</button>
      {entries && <button onClick={()=>{setEntries(undefined);setDeleting(undefined);}}>기록 잠그기</button>}
    </div>
    {view==='body' && visible && <MeasurementComparison entries={visible}/>}
    {!hasRecords() || visible?.length===0 ? <div className="ph-empty">
        <BookOpen size={32} aria-hidden="true"/><h2>아직 저장한 기록이 없어요</h2>
        <p>상담 중에 ‘요약·저장’을 누르면 여기에 남길 수 있어요.</p>
      </div> : !entries ? <div className="ph-card" key={revision}>
        <LockKeyhole size={23} aria-hidden="true"/><h2>개인 기록 열기</h2>
        <p>처음 저장할 때 설정한 비밀번호를 입력하세요. 다른 메뉴나 상담으로 이동하면 목록이 잠겨요.</p>
        <PasswordForm action="기록 열기" submit={async password=>{
          const records=await readRecords(password);
          if(revision===generation.current)setEntries(records);
        }}/>
      </div> : visible?.map(({id,session,savedAt,week})=>
        <article className="ph-card" key={id}>
          <small>{new Date(savedAt).toLocaleString('ko-KR')} 저장</small>
          {view==='all' && <h2>{session.turns.find(t=>t.question && t.topic!=='finish')?.question || (session.phase==='questions'?'체성분 상담':'운동 상담')}</h2>}
          {week && view!=='body' ? <>
            <h2>내 운동계획 · {week.plan.startDate}부터 1주</h2>
            <p>{session.answers.goal} · {week.plan.sessions.length}회 · {session.answers.minutes} 이내</p>
            {!!week.checkIns?.length && <p>운동 기록 {week.checkIns.length}/{week.plan.sessions.length}회차</p>}
          </>:<Summary session={session} view={view}/>}
          <div className="ph-row">
            {week && view!=='body' && <button className="ph-primary" onClick={()=>open({initial:session,initialWeek:week})}>계획 열기</button>}
            <button onClick={()=>open({initial:session})}>상담 다시 열기</button>
            {view==='all' && <button disabled={removing} onClick={()=>setDeleting(deleting===id?undefined:id)}>{deleting===id?'삭제 취소':'기록 삭제'}</button>}
          </div>
          {deleting===id && <>
            <p>이 상담과 연결된 체성분·운동 정보도 함께 지워져요. 되돌릴 수 없어요.</p>
            <PasswordForm action="이 기록 영구 삭제" submit={async password=>{
              setRemoving(true);
              try {await removeRecord(password,id);}
              finally {setRemoving(false);}
              setDeleting(undefined);
              setEntries(undefined);
            }}/>
          </>}
        </article>)}
  </section>;
}
