import type { ReactNode } from 'react';

export type Entry='new'|'import'|'visit'|'restore'|'backup';
export function StudioHeader({home,show,count=0}:{home?:()=>void;show?:()=>void;count?:number}) {
  return (
    <header className="studio-header"><div className="studio-brand"><span className="brand-symbol" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><path d="M5 19v-4m8 4V9m8 10V4"/></svg></span><div><div className="brand-name">Exercise Plan Studio</div></div></div><div className="header-tools">
        <button className="return-start" aria-label="1 시작" onClick={home}>시작으로</button>
        <span className="local-pill">로컬 작업 · 원본 미보관</span><a href="/?legacy=1" target="_blank" rel="noreferrer">기존 유산소 검사기</a>{count > 0 && <button onClick={show}>확정본 {count}</button>}</div></header>
  );
}

export function StudioFooter({save,restore,backup}:{save?:()=>void;restore:()=>void;backup:ReactNode}) {
  return (
      <footer className="studio-footer no-print"><div><p>직접 저장한 작업은 이 브라우저에 암호화해 보관합니다. 회원 정보·계획·확정 이력·확인값·작성 중인 TUG와 정정 이력을 포함합니다. 체성분 원본과 확인 전 입력은 제외합니다.</p><p>공용 기기에서는 저장하지 마세요. 불러오기는 현재 초안을 저장본으로 교체하며, 저장 데이터는 브라우저의 이 사이트 데이터 삭제로 제거할 수 있습니다.</p>
        <p>제3자 고지 · <a href="/licenses/pdf-components.txt" target="_blank" rel="noopener noreferrer">PDF·글꼴</a>
          {import.meta.env.PROD && <>{' · '}<a href="/licenses/dependencies.md" target="_blank" rel="noopener noreferrer">웹 의존성</a></>}
        </p>
      </div><div className="button-row"><button disabled={!save} onClick={save}>이 기기에 작업 저장</button><button onClick={restore}>저장한 작업 불러오기</button>{backup}</div></footer>
  );
}

// A downloaded edition and a restorable workspace have different lifetimes.
export function OutputSaveNotice({changed,bodyPending,save}:{
  changed:boolean; bodyPending:boolean; save:()=>void;
}) {
  return <aside className="output-save no-print" aria-label="확정 후 작업 보관">
    <div>
      <strong role="status">{changed ? '저장하지 않은 변경이 있습니다' : '마지막 저장 이후 작업 변경 없음'}</strong>
      {changed && <p>PDF를 받아도 초안과 확정 이력은 저장되지 않습니다. 공용 기기에서는 저장하지 마세요.</p>}
      {bodyPending && <p>체성분 원본과 확인 전 입력은 저장에서 제외됩니다.</p>}
    </div>
    {changed && <button type="button" onClick={save}>이 브라우저에 저장</button>}
  </aside>;
}
