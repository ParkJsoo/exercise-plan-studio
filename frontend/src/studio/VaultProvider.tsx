import { createContext, Fragment, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { unlock, vaultAccess, vaultInfo, type VaultAccess, type VaultSession } from './vault';

type Task=(db:VaultAccess)=>Promise<void>|void;
type Request={task:Task; fail:(message:string)=>void; finish:(ok:boolean)=>void; info:ReturnType<typeof vaultInfo>};
type Controls={run:(task:Task,fail:(message:string)=>void,background?:boolean)=>Promise<boolean>; control:ReactNode;dialogs:ReactNode};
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

  function done(req:Request,ok:boolean) {
    active.current=false;setRequest(undefined);setBusy(false);setError('');req.finish(ok);
  }
  async function execute(req:Request,password?:string) {
    setBusy(true);setError('');
    try {
      await navigator.locks.request('studio-backup',{ifAvailable:true},async lock=>{
        if(!lock)throw new Error('다른 탭이 저장소를 사용 중입니다. 잠시 후 다시 시도하세요.');
        const current=password===undefined?session:await unlock(localStorage,password,req.info.header);
        if(!current || current.header!==vaultInfo(localStorage).header)throw new Error('저장소 정보가 바뀌었습니다. 화면을 잠근 뒤 다시 여세요.');
        setSession(current);
        try {await req.task(vaultAccess(localStorage,current));}
        finally {
          const remaining=vaultInfo(localStorage).legacy.length;
          warn(remaining?(current.header===null?'비밀번호가 설정되지 않았습니다. 읽기 전용입니다. ':'')+
            '이전 자료 '+remaining+'건이 암호화되지 않았습니다. 열리는 자료는 파일로 백업하세요. 공간·권한을 확인하고 잠근 뒤 다시 여세요.':'');
        }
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
      if(active.current || (background && !session)){fail('저장소가 사용 중이거나 잠겨 있습니다. 다시 시도하세요.');finish(false);return;}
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
  const control=<>{session && <button className="vault-lock" onClick={()=>setClosing(true)}>저장소 잠그기</button>}
  </>;
  const dialogs=<>
    {warning && <p className="no-print" role="alert">{warning}</p>}
    {closing && <Modal cancel={()=>setClosing(false)}>
      <h2 id="vault-heading">이 탭의 저장소 잠그기</h2>
      <p>지금 화면을 닫으면 저장하지 않은 변경과 확인 전 자료가 사라집니다. 다른 탭은 따로 잠가 주세요.</p>
      <button onClick={()=>setClosing(false)}>현재 화면 유지</button>
      <button onClick={()=>{setSession(undefined);setClosing(false);warn('');reset(v=>v+1);window.scrollTo(0,0);}}>화면 닫고 잠그기</button>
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
        <p>기간 계획과 상담을 함께 보호합니다. 백업 파일과 별도의 비밀번호입니다. 잠그거나 새로고침할 때까지 이 탭에서 열립니다.</p>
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
  return <Context.Provider value={{run,control,dialogs}}><Fragment key={generation}>{children(!generation)}</Fragment></Context.Provider>;
}
