import { Navigate, useLocation, useNavigate } from 'react-router';
import { useStudio } from '../sessionStore';
import { useSession } from '../Session';
import { WeekView, paths } from '../studio/WeekView';
import { readiness } from '../studio/intakeState';
import { emptySettings } from '../studio/week';

export function PlanPage() {
  const { report, interests, state, set, stop, flag, recheck, leaveIntake, baseline,
    remember, applied, apply } = useSession();
  const edition=useStudio(s=>s.delivery.edition);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!report || !readiness(report,interests,state).ready) return <Navigate to="/consult" replace/>;
  const { answers, agreed, corrections } = state;
  const stage = (Object.keys(paths) as (keyof typeof paths)[]).find(k => paths[k] === pathname);
  const settings = state.settings ?? emptySettings();
  const current = applied?.settings===settings && applied.edition===edition &&
    applied.sheet===report.sheet && applied.revision===report.revision;
  if (!stage || (stage==='applied' && !current)) return <Navigate to="/plan" replace/>;
  return <WeekView {...{stop,flag,baseline,remember,stage,applied,apply}}
    d={{report,interests,answers,agreed,blocked:false,evaluated:corrections.flatMap(c=>c.evaluated?[c.evaluated]:[])}}
    s={settings} save={settings=>set({...state,settings})}
    recheck={ids=>{leaveIntake();recheck(ids);}}
    back={()=>{
      set({...state,agreed:undefined,settings:{...settings,checked:false}});
      apply(undefined);
      navigate('/consult');
    }}/>;
}
