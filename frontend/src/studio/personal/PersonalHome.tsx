import { useLayoutEffect, useState, useRef, type ReactElement, type ComponentProps } from 'react';
import { Activity, ArrowRight, BriefcaseBusiness, ChevronRight, Dumbbell, FileScan, Footprints, History, MessageCircle, Scale, ShieldCheck } from 'lucide-react';
import type { BodyChat } from '../BodyChat';
import { Library, type Collection } from './Library';
import { SaveSummary } from './SaveSummary';
import './personal.css';

const shortcuts = [
  {exercise:false, Icon:Scale, text:'체지방량과 체지방률의 차이는?', label:'체성분 이해하기'},
  {exercise:false, Icon:Dumbbell, text:'골격근량이 뭔가요?', label:'근육량 알아보기'},
  {exercise:true, Icon:Footprints, text:'운동 목표부터 정하고 싶어요', label:'운동 상담 시작'},
];
type Destination=Omit<ComponentProps<typeof BodyChat>,'close'|'renderActions'>;
type Screen='홈' | Collection;
const screens:Screen[]=['홈','내 체성분','내 운동','상담 기록'];

export function PersonalHome() {
  const [studio,setStudio]=useState<ReactElement>();
  const [screen,setScreen]=useState<Screen>('홈');
  const [chat,setChat]=useState<{View:typeof BodyChat;props:Destination}>();
  const [loading,setLoading]=useState(false);
  const [failed,setFailed]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const opener=useRef<HTMLElement|null>(null);
  const previousScreen=useRef(screen);
  const returning=useRef(false);
  // Restore focus at commit time, before the user's next input can take focus.
  useLayoutEffect(()=>{
    if(returning.current && !chat) {
      returning.current=false;
      if(opener.current?.isConnected)opener.current.focus({preventScroll:true});
      else heading.current?.focus();
    } else if(previousScreen.current!==screen)heading.current?.focus();
    previousScreen.current=screen;
  },[screen,chat]);

  async function open(props:Destination) {
    if(loading)return;
    opener.current=document.activeElement as HTMLElement;
    setFailed(false);
    setLoading(true);
    try {
      const {BodyChat}=await import('../BodyChat');
      setChat({View:BodyChat,props});
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }
  function close() {
    returning.current=true;
    setChat(undefined);
  }
  function enter(view:ReactElement) {
    window.history.replaceState(null,'','?studio=1');
    document.title='전문가 작업실 · 운동계획 스튜디오';
    setChat(undefined);
    opener.current=null;
    setStudio(view);
    window.scrollTo(0,0);
  }
  if(studio)return studio;
  return <main className="studio personal">
    <div inert={!!chat || loading}>
      <header className="ph-header">
        <div className="ph-width">
          <span className="ph-brand"><Activity size={29} strokeWidth={2.8} aria-hidden="true"/>운동상담 스튜디오</span>
          <nav aria-label="개인 상담">
            {screens.map(name=><button key={name} aria-current={name===screen?'page':undefined}
              onClick={()=>{setFailed(false);setScreen(name);}}>{name}</button>)}
          </nav>
          <a href="?studio=1"><BriefcaseBusiness size={17} aria-hidden="true"/>전문가 작업실</a>
        </div>
      </header>
      <div className="ph-width ph-content">
        {screen==='홈' ? <>
          <section className="ph-hero">
            <div className="ph-intro">
              <h1 tabIndex={-1} ref={heading}>내 몸을 이해하고<br/>맞는 운동을 찾아요</h1>
              <p>인바디 결과를 쉽게 풀어 드려요.<br/>결과지 없이도 운동 상담을 시작할 수 있어요.</p>
              <div className="ph-choices">
                <button className="ph-primary" onClick={()=>open({start:'measure'})}><FileScan size={20} aria-hidden="true"/>결과지 입력</button>
                <button onClick={()=>open({start:'question'})}><MessageCircle size={19} aria-hidden="true"/>체성분 상담 시작</button>
              </div>
              <button className="ph-plan-start" onClick={()=>open({start:'exercise'})}>
                <Footprints size={19} aria-hidden="true"/>운동계획 상담 바로 시작<ArrowRight size={17} aria-hidden="true"/>
              </button>
            </div>
          </section>
          <section className="ph-prompts">
            <h2>이렇게 시작해 보세요</h2>
            <div>{shortcuts.map(({Icon,text,label,exercise})=>
              <button key={label} onClick={()=>open(exercise ? {start:'exercise'} : {prompt:text})}>
                <span><Icon size={22} aria-hidden="true"/></span>
                <span><small>{label}</small>{text}</span><ChevronRight size={19} aria-hidden="true"/>
              </button>)}</div>
          </section>
          <div className="ph-privacy"><ShieldCheck size={18} aria-hidden="true"/>
            <span>직접 저장한 상담만 이 브라우저에 암호화해 보관해요.</span>
            <button onClick={()=>setScreen('상담 기록')}><History size={16} aria-hidden="true"/>기록 보기<ArrowRight size={15} aria-hidden="true"/></button>
          </div>
        </> : <>
          <h1 tabIndex={-1} ref={heading}>{screen}</h1>
          {!chat && <Library key={screen} screen={screen} open={open}/>}
        </>}
      </div>
    </div>
    {loading && <p role="status" className="ph-banner">상담 화면을 열고 있어요.</p>}
    {failed && <p role="alert" className="ph-banner">상담을 열지 못했어요. 연결을 확인한 뒤 다시 시도하세요.<button onClick={()=>setFailed(false)}>닫기</button></p>}
    {chat && <chat.View {...chat.props} close={close} renderActions={(session,summary)=><SaveSummary trigger={summary} session={session} enter={enter}/>}/>}
  </main>;
}
