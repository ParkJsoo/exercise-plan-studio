import {useLayoutEffect,useRef,useState} from 'react';
import {useVault} from './VaultProvider';
import type {VaultAccess} from './vault';

export function useAutosave(id:string,text:string,dirty:boolean,blocked:boolean,save:(db:VaultAccess)=>Promise<void>,paused=false) {
  const vault=useVault();
  const [target,setTarget]=useState('');
  const enabled=target===id;
  const [failure,setFailure]=useState('');
  const latest=useRef({save,vault});
  useLayoutEffect(()=>{latest.current={save,vault};});
  useLayoutEffect(()=>{
    setTarget('');
    setFailure('');
  },[id]);
  function write(background:boolean) {
    setFailure('');
    return latest.current.vault.run(latest.current.save,setFailure,background);
  }
  useLayoutEffect(()=>{
    const slot=vault.flush;
    slot.current=enabled && dirty && !vault.locked && !paused?()=>blocked?Promise.resolve(false):write(true):null;
    return ()=>{slot.current=null;};
  },[enabled,dirty,blocked,vault.locked,paused]);
  useLayoutEffect(()=>{
    if(vault.locked || paused)return;
    if(!dirty && enabled)setFailure('');
    if(!enabled||!dirty||blocked)return;
    const timer=setTimeout(()=>void write(true),800);
    const flush=()=>{if(document.hidden){clearTimeout(timer);void write(true);}};
    document.addEventListener('visibilitychange',flush);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',flush);};
  },[id,enabled,text,dirty,blocked,vault.locked,paused]);
  if(paused)return enabled ? <span>면담 중 자동 저장 일시 중지</span> : null;
  return <>
    <button className="auto-toggle" aria-pressed={enabled}
      aria-label={enabled?'자동 저장 끄기':'이 작업 자동 저장 켜기'} disabled={!enabled&&blocked} onClick={async()=>{
      if(enabled){setTarget('');setFailure('');}
      else if(await write(false))setTarget(id);
    }}>자동 저장</button>
    {enabled && <span aria-live="polite">{blocked?'운동 조건 적용 후 저장':failure?'자동 저장 확인 필요':dirty?'자동 저장 대기':'자동 저장 완료'}</span>}
    {failure && <span role="alert">자동 저장 실패 · {failure} 현재 입력을 백업하거나 다시 저장하세요.</span>}
  </>;
}
