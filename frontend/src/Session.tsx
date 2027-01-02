import { Button } from './components/Controls';
import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { changeRow, checkDate, type Draft } from './studio/bodyRows';
import type { Metric } from './studio/bodyMeasurement';
import { currentReport } from './studio/explanation';
import type { Interests } from './studio/intent';
import { carrySchedule, sections, type Signal } from './studio/intake';
import { changedInterests, rescreen } from './studio/intakeState';
import { Resolution } from './studio/Safety';
import { replaceSheet, useField, useStudio } from './sessionStore';

function useFlow(finish: () => void) {
  const navigate = useNavigate();
  const started = useStudio(s=>s.started);
  const draft = useStudio(s=>s.draft);
  function setDraft(next:Draft | ((old:Draft)=>Draft)) {
    useStudio.setState(old=>{
      const draft = typeof next==='function' ? next(old.draft) : next;
      if (old.draft.revision===draft.revision && old.draft.sheet===draft.sheet) return {draft};
      const {settings}=old.state;
      return {draft,review:null,consulting:false,applied:undefined,baseline:undefined,
        state:{...old.state,agreed:undefined,settings:settings && {...settings,checked:false,picks:{}}}};
    });
  }
  const [file] = useField('file');
  const [review, setReview] = useField('review');
  const report = currentReport(draft, review);
  const [writing, compose] = useField('writing');
  const [text, write] = useField('text');
  const [question, choose] = useField('question');
  const [interests, save] = useField('interests');
  const [state, set] = useField('state');
  const [pending, mark] = useField('pending');
  const [editing, editChoices] = useField('editing');
  const [signal, flag] = useField('signal');
  const [warnings, queue] = useField('warnings');
  const [baseline, remember] = useField('baseline');
  const [applied, apply] = useField('applied');
  const [consulting,allowConsult] = useField('consulting');
  const stop = useRef<(() => void) | null>(null);
  const [lastDate, rememberDate] = useField('lastDate');

  function change(next: Interests) {
    set(old => changedInterests(old, interests, next));
    save(next);
  }
  useLayoutEffect(() => {
    if (!report || lastDate === report.measuredOn) return;
    rememberDate(report.measuredOn);
    set(old => {
      const answers = {...old.answers};
      for (const key of ['change','direction','healthChange']) delete answers[key];
      return {...old, answers, agreed:undefined, step:0};
    });
  }, [report?.measuredOn]);
  function enter() {
    if (warnings.length) {
      flag(warnings[0]);
      queue(old => old.slice(1));
      return;
    }
    stop.current?.();
    set(old => ({...old,agreed:undefined,step:old.agreed !== undefined ? sections.length : old.step}));
    allowConsult(true);
    navigate('/consult');
  }
  function leaveIntake() {
    const answers = {...state.answers};
    const next = carrySchedule(interests, answers);
    if (next.minutes) delete answers.minutes;
    delete answers.days;
    delete answers.place;
    set({...state, answers, agreed:undefined});
    save(next);
    apply(undefined);
  }
  function backToAnalysis() {
    choose(null);
    leaveIntake();
    editChoices(true);
    navigate('/analysis');
  }
  function edit() {
    allowConsult(false);
    setReview(null);
    navigate('/report');
  }
  function recheck(ids:(Metric|'date')[]) {
    const fields = new Set(ids);
    if (fields.delete('fatPercent')) {
      fields.add('weight');
      fields.add('fatMass');
    }
    setDraft(d => [...fields].reduce((value,id) => id === 'date' ? checkDate(value, false) :
      changeRow(value, id, { checked: false }), d));
    edit();
  }
  return { started, consulting, draft, setDraft,
    file, replaceFile:replaceSheet, report, setReview, writing, compose, text, write, question, choose, interests,
    change, state, set, pending, mark, editing, editChoices, signal, flag, warnings,
    defer:(s:Signal) => queue(old => s.level === 'urgent' ? [s,...old] : [...old,s]),
    baseline, remember, applied, apply, stop, enter, leaveIntake, backToAnalysis, edit, recheck, finish };
}

const Context = createContext<ReturnType<typeof useFlow> | null>(null);
export const useSession = () => useContext(Context)!;

const titles: Record<string,string> = {
  '/':'인바디 운동 상담', '/report':'결과지 입력', '/analysis':'결과 해석',
  '/consult':'운동 전 상담', '/plan':'동작과 일정', '/plan/options':'운동 조합',
  '/plan/adjust':'조건 변경', '/plan/week':'첫 주 운동 계획', '/plan/delivery':'내 운동 계획',
};

function ActiveSession({finish}:{finish:()=>void}) {
  const flow = useFlow(finish);
  const { pathname } = useLocation();
  const { signal, state, interests } = flow;
  const storageError = useStudio(s=>s.storageError);
  const previewError = useStudio(s=>s.previewError);
  useLayoutEffect(() => {
    document.title = signal && pathname!=='/' ? '응답 확인' : titles[pathname] ?? titles['/'];
    if (!signal) document.querySelector('h1')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }, [pathname, signal]);

  if (signal && pathname!=='/') return <main className="studio">
    <div className="page-heading"><h1 tabIndex={-1}>응답 확인</h1><Button variant="quiet" onClick={finish}>처음으로</Button></div>
    <section className="summary intake">
      <Resolution signal={signal} resolve={change => {
        flow.set(rescreen(state, interests, change));
        flow.remember(undefined);
        flow.apply(undefined);
        flow.flag(undefined);
      }}/>
    </section>
  </main>;
  return <Context.Provider value={flow}>
    {storageError && <p role="alert">이 탭에 저장할 수 없어요. 새로고침 전까지 입력을 유지해요.</p>}
    {!storageError && previewError && pathname==='/report' && <p role="status">입력값은 유지되지만 원본 미리보기는 새로고침 후 복구할 수 없어요.</p>}
    <Outlet/>
  </Context.Provider>;
}

export function Session() {
  const navigate = useNavigate();
  return <ActiveSession finish={() => navigate('/',{replace:true})}/>;
}

export function RequireConsent() {
  const { started, report, writing, finish, backToAnalysis } = useSession();
  const adjusting = useStudio(s=>s.adjustment.touched);
  const reviewing = useStudio(s=>!!s.risk || s.correction);
  const { pathname } = useLocation();
  if (!started) return <Navigate to="/" replace/>;
  if (report && writing && reviewing && pathname!=='/analysis') return <Navigate to="/analysis" replace/>;
  if (report && adjusting && pathname!=='/plan/adjust') return <Navigate to="/plan/adjust" replace/>;
  const phase = pathname.startsWith('/plan') ? 3 : ['/report','/analysis','/consult'].indexOf(pathname);
  return <main className="studio">
    <ol className="steps" aria-label="상담 진행 단계">
      {['결과지','해석','상담','운동 계획'].map((label,index) =>
        <li key={label} aria-current={phase===index?'step':undefined}>
          {phase===2 && index===1
            ? <Button variant="quiet" aria-label="설명으로 돌아가기" onClick={backToAnalysis}>{label}</Button>
            : label}
        </li>)}
    </ol>
    <div className="page-heading">
      <h1 tabIndex={-1}>{titles[pathname]}</h1>
      <Button variant="quiet" onClick={finish}>처음으로</Button>
    </div>
    <Outlet/>
  </main>;
}

export function RequireReport() {
  const { report, warnings, pending, writing, consulting, text } = useSession();
  const { pathname } = useLocation();
  if (!report) return <Navigate to="/report" replace/>;
  if (pathname !== '/analysis' && (!consulting || warnings.length || (pending && !!text.trim()) || writing))
    return <Navigate to="/analysis" replace/>;
  return <Outlet/>;
}
