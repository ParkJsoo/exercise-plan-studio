import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './studio/studio.css';
import { StartChoices } from './studio/StartChoices';
import { StudioHeader, StudioFooter, type Entry } from './studio/StudioFrame';
import './studio/intake.css';
import './studio/system.css';

const loadStudio=()=>import('./studio/Studio');
function prepare(event:React.SyntheticEvent) {
  if(event.target instanceof Element && event.target.closest('button'))void loadStudio().catch(()=>{});
}

function Start() {
  const [screen,setScreen]=useState<ReactNode>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  async function open(entry:Entry) {
    if(loading)return;
    setLoading(true);
    setError(false);
    try {
      const {Studio}=await loadStudio();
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
      <StartChoices begin={open} chooseVisit={()=>open('visit')}/>
      {loading && <p role="status">작업 화면을 여는 중입니다.</p>}
      {error && <p role="alert">작업 화면을 열지 못했습니다. 연결을 확인하고 새로고침하세요.</p>}
      <StudioFooter restore={()=>open('restore')} backup={<button onClick={()=>open('backup')}>백업·복원</button>}/>
    </div>
  </main>;
}
const root=createRoot(document.getElementById('root')!);
if(new URLSearchParams(location.search).has('legacy')) {
  import('./app').then(({App})=>root.render(<App/>))
    .catch(()=>root.render(<p role="alert">검사기를 열지 못했습니다. 연결을 확인하고 새로고침하세요.</p>));
} else root.render(<Start/>);
