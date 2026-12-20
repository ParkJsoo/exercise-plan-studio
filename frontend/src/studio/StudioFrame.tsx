import type { ReactNode } from 'react';
import './studioFrame.css';

export type Entry='new'|'import'|'visit'|'memo'|'restore'|'backup';

export function StudioHeader({home, newMember, show, count=0}:{
  home?:()=>void; newMember?:()=>void; show?:()=>void; count?:number;
}) {
  return (
    <header className="studio-header">
      <div className="studio-brand">
        <svg aria-hidden="true" width="28" height="28" viewBox="0 0 26 26" fill="none"
          stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
          <path d="M5 19v-4m8 4V9m8 10V4"/>
        </svg>
        <span className="brand-name">운동계획 스튜디오</span>
      </div>
      <div className="header-tools">
        {home && <button type="button" className="return-start" onClick={home}>시작으로</button>}
        {newMember && <button type="button" onClick={newMember}>새 회원 시작</button>}
        {count > 0 && <button type="button" onClick={show}>확정본 {count}</button>}
      </div>
    </header>
  );
}

export function WorkflowSteps({labels,active}:{labels:string[];active:number}) {
  return <ol className="workflow-steps no-print" aria-label="작업 진행 단계">
    {labels.map((label,i)=><li key={label} aria-current={active===i?'step':undefined}>
      <span aria-hidden="true">{i+1}</span>{label}
    </li>)}
  </ol>;
}

export function StorageBar({status,save,automatic,children}:{
  status?:string;save?:ReactNode;automatic?:ReactNode;children:ReactNode;
}) {
  return <div className="storage-bar">
    {save && <div className="save-state">
      {status && <strong>{status}</strong>}
      {save}
      {automatic}
    </div>}
    <div className="frame-actions">
      <strong><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M3 6h6l2 2h10v12H3zM3 6V4h6l2 2h7v2"/>
      </svg>이 기기의 작업</strong>
      {children}
      {!save && automatic}
    </div>
  </div>;
}

export function StudioFooter({status,save,restore,automatic,backup}:{
  status?:string;save?:()=>void;restore:()=>void;automatic?:ReactNode;backup:ReactNode;
}) {
  return (
    <footer className="studio-footer no-print">
      <StorageBar status={status} automatic={automatic}
        save={save && <button type="button" onClick={save}>{status?'작업 저장':'이 기기에 작업 저장'}</button>}>
        <button type="button" onClick={restore}>저장한 작업 불러오기</button>
        {backup}
      </StorageBar>
      <div className="frame-info">
        <details>
          <summary>저장 안내 및 지원 범위</summary>
          <p>공용 기기에서는 저장하지 마세요. 저장한 작업은 이 브라우저에 암호화해 보관합니다. 회원 정보, 계획, 확정 이력, 확인값, 작성 중인 TUG와 정정 이력이 포함됩니다. 체성분 원본과 확인 전 입력은 제외합니다.</p>
          <p>불러오면 현재 초안이 저장본으로 바뀝니다. 저장한 자료를 모두 지우려면 브라우저에서 이 사이트의 데이터를 삭제하세요.</p>
          <p>성인의 체력 증진, 체성분 관리, 근력, 근비대와 담당자가 확인한 재활 범위를 지원합니다. 앱이 제안한 운동량은 전문가가 검토할 초안이며 회원의 수행 능력이나 임상적 안전성을 보장하지 않습니다.</p>
          <div className="frame-notices">
            <a href="/licenses/pdf-components.txt" target="_blank" rel="noopener noreferrer">PDF·글꼴</a>
            {import.meta.env.PROD && <a href="/licenses/dependencies.md" target="_blank" rel="noopener noreferrer">웹 의존성</a>}
          </div>
        </details>
      </div>
    </footer>
  );
}

// A downloaded edition and a restorable workspace have different lifetimes.
export function OutputSaveNotice({changed,bodyPending,save}:{
  changed:boolean; bodyPending:boolean; save:()=>void;
}) {
  return <aside className="output-save no-print" aria-label="확정 후 작업 보관">
    <div>
      <strong>{changed ? '저장하지 않은 변경이 있습니다' : '마지막 저장 이후 작업 변경 없음'}</strong>
      {changed && <p>PDF를 받아도 초안과 확정 이력은 저장되지 않습니다. 공용 기기에서는 저장하지 마세요.</p>}
      {bodyPending && <p>체성분 원본과 확인 전 입력은 저장에서 제외됩니다.</p>}
    </div>
    {changed && <button type="button" onClick={save}>이 브라우저에 저장</button>}
  </aside>;
}
