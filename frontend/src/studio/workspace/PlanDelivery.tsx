import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { Check } from 'lucide-react';
import { confirmationTime, seoulDate } from '../dates';
import { HandoutActions } from '../Handout';
import { projectPlan } from '../handoutDocument';
import { PerformancePanel } from '../PerformancePanel';
import { HistoricalEvidence } from '../PeriodEvidence';
import { PlanOutput } from '../PlanOutput';
import { OutputSaveNotice } from '../StudioFrame';
import type { SavedWorkspace } from '../storage';

type Props = {
  finals: SavedWorkspace['finals'];
  output: SavedWorkspace['finals'][number];
  select: (id: string) => void;
  hasDraft: boolean;
  back: () => void;
  performance: Pick<ComponentProps<typeof PerformancePanel>, 'entries' | 'today' | 'pending' | 'blocked' | 'record' | 'apply'>;
  storage: Omit<ComponentProps<typeof OutputSaveNotice>, 'collection'>;
};

export function PlanDelivery({finals, output, select, hasDraft, back, performance, storage}: Props) {
  const [outputSession,setOutputSession]=useState(0);
  const shownFinal=output.snapshot.id;
  const edition=finals.indexOf(output)+1;
  const selectedVersion=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    if(!selectedVersion.current)return;
    selectedVersion.current.focus({preventScroll:true});
    window.scrollTo(0,0);
    selectedVersion.current.scrollIntoView({block:'nearest'});
  },[shownFinal]);

  return <div className="plan-delivery">
    <div className="delivery-actions no-print">
      <section className="saved-versions no-print" aria-label="확정본 선택과 전달">
        <div className="edition-heading">
          <h2>회원용 운동계획서</h2>
          <button onClick={back}>{hasDraft?'계획 상담으로 돌아가기':'새 초안 준비하기'}</button>
        </div>
        <div className="edition-list">
          {finals.map((item,i)=>{
            const chosen=item.snapshot.id===shownFinal;
            const confirmed=confirmationTime(item.snapshot.confirmedAt);
            return <button key={item.snapshot.id} ref={chosen?selectedVersion:null} aria-pressed={chosen}
              title={`작업 버전 v${item.snapshot.plan.revision}`}
              onClick={()=>select(item.snapshot.id)}>
              {chosen && <Check size={17} aria-hidden="true"/>}확정본 {i+1} · {confirmed?seoulDate(confirmed):'날짜 미확인'}
            </button>;
          })}
        </div>
        <HandoutActions key={output.snapshot.id} prepare={async signal=>(await import('../handoutPdf')).preparePlanPdf(output.snapshot,output.body,edition,signal)}/>
        {output.snapshot.plan.sessions.length>0 && <PerformancePanel key={'performance-'+output.snapshot.id} snapshot={output.snapshot}
          edition={edition} latest={finals.at(-1)===output} selected={outputSession} {...performance}/>}
      </section>
      <OutputSaveNotice collection="저장한 운동계획" {...storage}/>
    </div>
    <div className="delivery-sheet" key={output.snapshot.id}>
      <PlanOutput onSession={setOutputSession} document={projectPlan(output.snapshot,output.body,edition)}/>
      <HistoricalEvidence snapshot={output.snapshot}/>
    </div>
  </div>;
}
