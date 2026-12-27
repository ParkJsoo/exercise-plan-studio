import { createContext, Fragment, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {lockStamp,notifyLock,useTabLock} from './useTabLock';
import { changePassword, resume, unlock, vaultAccess, vaultInfo, type VaultAccess, type VaultSession } from './vault';

type Task=(db:VaultAccess)=>Promise<void>|void;
type Request={task:Task; fail:(message:string)=>void; finish:(ok:boolean)=>void; info:ReturnType<typeof vaultInfo>};
type Controls={
  flush:{current:(()=>Promise<boolean>)|null};
  beforeClose:{current:(()=>boolean)|null};
  locked:boolean; covered:boolean; busy:boolean;
  run:(task:Task,fail:(message:string)=>void,background?:boolean)=>Promise<boolean>;
  lock:ReactNode;manage:ReactNode;dialogs:ReactNode;
};
const Context=createContext<Controls|null>(null);
export const useVault=()=>useContext(Context)!;
const message=(e:unknown)=>e instanceof Error&&e.constructor===Error?e.message:'저장소를 열 수 없습니다. 이 브라우저의 권한을 확인하세요.';

function Modal({children,cancel}:{children:ReactNode;cancel:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog className="workspace-picker backup-dialog vault-dialog no-print" aria-labelledby="vault-heading" ref={ref}
    onCancel={e=>{e.preventDefault();cancel();}}>{children}</dialog>;
}
export function VaultProvider({children}:{children:(initial:boolean)=>ReactNode}) {
  const [generation,reset]=useState(0);
  const [session,setSession]=useState<VaultSession>();
  const [request,setRequest]=useState<Request>();
  const [busy,setBusy]=useState(false);
  const [closing,setClosing]=useState(false);
  const [warning,warn]=useState('');
  const [error,setError]=useState('');
  const active=useRef(false);

  const flush=useRef<(()=>Promise<boolean>)|null>(null);
  const beforeClose=useRef<(()=>boolean)|null>(null);
  const [locked,setLocked]=useState<{proof:string;readonly:boolean}>();
  const [manage,setManage]=useState(false);
  const [notice,setNotice]=useState('');
  const [counts,setCounts]=useState({total:0,remaining:0});
  const paused=useRef(false);

  function status(current:VaultSession) {
    if(current.detached) {
      warn('다른 탭에서 저장소를 설정했습니다. 이 화면은 읽기 전용입니다. 현재 입력을 한 건으로 백업한 뒤 다시 여세요.');
      return;
    }
    const remaining=vaultInfo(localStorage).legacy.length;
    setCounts({remaining,total:vaultAccess(localStorage,current).allKeys().length});
    warn(remaining?(current.header===null?'비밀번호가 설정되지 않았습니다. 읽기 전용입니다. ':'')+
      '이전 자료 '+remaining+'건이 암호화되지 않았습니다. 열리는 자료는 파일로 백업하세요. 공간·권한을 확인하고 잠근 뒤 다시 여세요.':'');
  }
  function suspend(broadcast:boolean) {
    if(!session || paused.current)return;
    const saving=flush.current?.();
    paused.current=true;
    setLocked({proof:session.proof,readonly:session.header===null});
    setNotice('저장하지 않은 입력은 이 탭에만 남습니다. 새로고침하지 마세요.');
    setManage(false);setClosing(false);setError('');setSession(undefined);
    if(broadcast)notifyLock();
    void saving?.then(ok=>{if(!ok)setNotice('잠금 직전 자동 저장 실패 · 잠금을 풀고 입력을 확인한 뒤 다시 저장하세요.');});
  }
  useTabLock(session,suspend);
  useLayoutEffect(()=>{if(generation)notifyLock();},[generation]);
  async function settings(task:()=>Promise<VaultSession>) {
    if(active.current)return;
    active.current=true;setBusy(true);setError('');
    try {
      const stamp=lockStamp();
      await navigator.locks.request('studio-backup',{ifAvailable:true},async lock=>{
        if(!lock)throw new Error('다른 탭이 저장소를 사용 중입니다. 잠시 후 다시 시도하세요.');
        const current=await task();
        if(paused.current && !locked)return;
        if(locked && stamp!==lockStamp())throw new Error('다른 탭에서 잠갔습니다. 다시 열어 주세요.');
        status(current);
        paused.current=false;setSession(current);setLocked(undefined);
        setManage(false);setClosing(false);
      });
    } catch(e){setError(message(e));}
    finally {active.current=false;setBusy(false);}
  }

  function done(req:Request,ok:boolean) {
    active.current=false;setRequest(undefined);setBusy(false);setError('');req.finish(ok);
  }
  async function execute(req:Request,password?:string) {
    setBusy(true);setError('');
    try {
      const stamp=lockStamp();
      await navigator.locks.request('studio-backup',{ifAvailable:true},async lock=>{
        if(!lock)throw new Error('다른 탭이 저장소를 사용 중입니다. 잠시 후 다시 시도하세요.');
        const current=password===undefined?session:await unlock(localStorage,password,req.info.header);
        if(password!==undefined && stamp!==lockStamp())throw new Error('다른 탭에서 잠갔습니다. 다시 열어 주세요.');
        if(!current || current.header!==vaultInfo(localStorage).header)throw new Error('저장소 정보가 바뀌었습니다. 화면을 잠근 뒤 다시 여세요.');
        if(!paused.current)setSession(current);
        try {await req.task(vaultAccess(localStorage,current));}
        finally {status(current);}
      });
      done(req,true);
    } catch(e) {
      const detail=message(e);
      if(password!==undefined && detail.startsWith('저장소 비밀번호')) {
        setError(detail);setBusy(false);
      } else {
        req.fail(detail);
        done(req,false);
      }
    }
  }
  function run(task:Task,fail:(text:string)=>void,background=false) {
    return new Promise<boolean>(finish=>{
      if(paused.current || active.current || (background && !session)){fail('저장소가 사용 중이거나 잠겨 있습니다. 다시 시도하세요.');finish(false);return;}
      try {
        if(!crypto.subtle||!navigator.locks)throw new Error('암호화 저장은 HTTPS 또는 localhost에서 지원하는 브라우저로 이용하세요.');
        const req={task,fail,finish,info:vaultInfo(localStorage)};
        active.current=true;
        if(!background)setRequest(req);
        if(session)void execute(req);
      } catch(e){fail(message(e));finish(false);}
    });
  }
  const create=request?.info.header===null;
  const cancel=()=>{if(request&&!busy)done(request,false);};
  const lock=session && <button className="vault-lock" onClick={()=>setClosing(true)}>저장소 잠그기</button>;
  const manageButton=session && !session.detached &&
    <button onClick={()=>{status(session);setError('');setManage(true);}}>저장소 관리</button>;
  const dialogs=<>
    {warning && <p className="no-print" role="alert">{warning}</p>}
    {closing && <Modal cancel={()=>setClosing(false)}>
      <h2 id="vault-heading">열린 저장소 잠그기</h2>
      <p>다른 탭의 작업은 화면을 가리고 입력을 유지합니다. 이 탭도 입력을 남기려면 화면을 유지하세요. 닫으면 미저장 변경과 확인 전 자료가 사라집니다.</p>
      <button onClick={()=>setClosing(false)}>현재 화면 유지</button>
      <button className="primary" onClick={()=>suspend(true)}>입력 유지하고 잠그기</button>
      <button disabled={busy} onClick={async()=>{
        // A destructive lock replaces the whole workspace. A screen-only lock
        // must still hide the current input immediately, even from another tab.
        if(beforeClose.current && !beforeClose.current()){setClosing(false);return;}
        if(flush.current && !await flush.current()){setClosing(false);setNotice('');warn('자동 저장을 완료하지 못했습니다. 입력을 확인한 뒤 다시 저장하세요.');return;}
        setSession(undefined);setClosing(false);warn('');reset(v=>v+1);window.scrollTo(0,0);
      }}>화면 닫고 잠그기</button>
    </Modal>}
    {manage && session && <Modal cancel={()=>{if(!busy)setManage(false);}}>
      <h2 id="vault-heading">저장소 관리</h2>
      <p>전체 {counts.total}건 · 암호화 {counts.total-counts.remaining}건 · 평문 {counts.remaining}건</p>
      {busy ? <p role="status">처리 중…</p> : <form onSubmit={e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        const pass=String(data.get('pass')),next=String(data.get('next'));
        if(!session.header && pass!==data.get('repeat'))setError('두 비밀번호가 다릅니다.');
        else if(counts.remaining)void settings(()=>unlock(localStorage,pass,session.header));
        else if(next!==data.get('repeat'))setError('두 비밀번호가 다릅니다.');
        else void settings(()=>changePassword(localStorage,session,pass,next));
      }}>
        <p>{counts.remaining?'기존 창을 닫고 공간을 확보한 뒤 이전하세요. 손상된 자료는 평문으로 남을 수 있습니다.':'변경하면 다른 탭이 잠깁니다. 기존 백업 파일의 비밀번호는 그대로입니다.'}</p>
        <label>{session.header?'현재 비밀번호':'설정할 비밀번호'}<input type="password" name="pass" required minLength={12} autoComplete="current-password"/></label>
        {!session.header && <label>설정할 비밀번호 확인<input type="password" name="repeat" required autoComplete="new-password"/></label>}
        {!counts.remaining && <>
          <label>새 비밀번호<input type="password" name="next" required minLength={12} autoComplete="new-password"/></label>
          <label>새 비밀번호 확인<input type="password" name="repeat" required autoComplete="new-password"/></label>
        </>}
        <button className="primary">{counts.remaining?'평문 이전 재시도':'비밀번호 변경'}</button>
        <button type="button" onClick={()=>setManage(false)}>취소</button>
      </form>}
      {error && <p role="alert">{error}</p>}
    </Modal>}
    {request && <Modal cancel={cancel}>
      <h2 id="vault-heading">{create?'이 브라우저의 저장소 설정':'저장소 잠금 해제'}</h2>
      {busy ? <p role="status">저장 자료를 처리하고 있습니다.</p> :
      <form onSubmit={e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        const pass=String(data.get('pass'));
        if(create && pass!==data.get('repeat')){setError('두 비밀번호가 다릅니다.');return;}
        void execute(request,pass);
      }}>
        <p>기간 계획과 상담을 함께 보호합니다. 백업 파일과 별도의 비밀번호입니다. 15분 동안 사용하지 않거나 다른 탭에서 잠그면 화면을 가립니다.</p>
        {create && <p>12자 이상으로 설정하세요. 비밀번호를 잊으면 복구할 수 없습니다. 암호화 백업을 별도로 보관하세요.</p>}
        {!!request.info.legacy.length && <p>기존 자료 {request.info.legacy.length}건을 확인해 한 건씩 암호화합니다. 중단되면 같은 비밀번호로 다시 열어 주세요.</p>}
        <label>저장소 비밀번호<input type="password" name="pass" required minLength={12} autoComplete={create?'new-password':'current-password'}/></label>
        {create && <label>저장소 비밀번호 확인<input type="password" name="repeat" required autoComplete="new-password"/></label>}
        {error && <p role="alert">{error}</p>}
        <button className="primary">{create?'설정하고 계속':'잠금 해제'}</button>
        <button type="button" onClick={cancel}>취소</button>
      </form>}
    </Modal>}
  </>;
  return <Context.Provider value={{run,lock,manage:manageButton,dialogs,flush,beforeClose,locked:!!locked,
    covered:!!locked || closing || manage || !!request,busy}}>
    <div style={{display:locked?'none':'contents'}} inert={!!locked}>
      <Fragment key={generation}>{children(!generation)}</Fragment>
    </div>
    {locked && <div className="studio"><Modal cancel={()=>{}}>
      <h2 id="vault-heading">작업 화면이 잠겼습니다</h2>
      <p>{notice}</p>
      {busy ? <p>처리 중…</p> : <form onSubmit={e=>{
        e.preventDefault();
        const pass=String(new FormData(e.currentTarget).get('pass'));
        void settings(()=>resume(localStorage,pass,locked.proof,locked.readonly));
      }}>
        <label>저장소 비밀번호<input type="password" required minLength={12} name="pass" autoComplete="current-password"/></label>
        <button className="primary">잠금 해제</button>
      </form>}
      {error && <p role="alert">{error}</p>}
    </Modal></div>}
  </Context.Provider>;
}
