import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { PersonalHome } from './studio/personal/PersonalHome';
import './studio/studio.css';
import { StartChoices } from './studio/StartChoices';
import { StudioHeader, StudioFooter, type Entry } from './studio/StudioFrame';
import './studio/intake.css';
import './studio/system.css';

const loadStudio=()=>import('./studio/Studio');
let ready:typeof import('./studio/Studio')|undefined;
let pending:ReturnType<typeof loadStudio>|undefined;
function warm() {
  pending??=loadStudio().then(module=>ready=module).catch(error=>{
    pending=undefined;
    throw error;
  });
  return pending;
}
function prefetch() {
  const {connection}=navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}};
  if(document.hidden||!navigator.onLine||connection?.saveData||['slow-2g','2g','3g'].includes(connection?.effectiveType??''))return;
  void warm().catch(()=>{});
}
function prepare(event:React.SyntheticEvent) {
  if(event.target instanceof Element && event.target.closest('button'))prefetch();
}

function Start() {
  const [screen,setScreen]=useState<ReactNode>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(screen||loading||error)return;
    let idle:number|undefined;
    const frame=requestAnimationFrame(()=>{
      if(window.requestIdleCallback)idle=window.requestIdleCallback(prefetch,{timeout:800});
      else idle=window.setTimeout(prefetch,0);
    });
    return ()=>{
      cancelAnimationFrame(frame);
      if(idle!==undefined) {
        if(window.cancelIdleCallback)window.cancelIdleCallback(idle);
        else clearTimeout(idle);
      }
    };
  },[screen,loading,error]);
  async function open(entry:Entry) {
    if(loading)return;
    if(ready){setScreen(<ready.Studio entry={entry}/>);return;}
    setLoading(true);
    setError(false);
    try {
      const {Studio}=await warm();
      setScreen(<Studio entry={entry}/>);
    } catch {
      setError(true);
      setLoading(false);
    }
  }
  if(screen)return screen;
  return <main className="studio" data-step="start" aria-busy={loading}>
    <StudioHeader/>
    <div className="studio-content" onFocus={prepare} onPointerOver={prepare}>
      <StartChoices begin={open} chooseVisit={(_,mode)=>open(mode)}/>
      {loading && <p role="status">작업 화면을 여는 중입니다.</p>}
      {error && <p role="alert">작업 화면을 열지 못했습니다. 연결을 확인하고 새로고침하세요.</p>}
      <StudioFooter start archive={()=>open('archive')} restore={()=>open('restore')} backup={<button onClick={()=>open('backup')}>백업·복원</button>}/>
    </div>
  </main>;
}
const params=new URLSearchParams(location.search);
const expert=params.get('studio')==='1' || params.get('legacy')==='1';
if (expert) document.title='전문가 작업실 · 운동계획 스튜디오';
createRoot(document.getElementById('root')!).render(expert ? <Start/> : <PersonalHome/>);
