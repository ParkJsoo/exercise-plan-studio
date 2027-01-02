import { useNavigate } from 'react-router';
import { useSession } from '../Session';
import { Intake } from '../studio/IntakeView';

export function ConsultationPage() {
  const { report, interests, state, set, flag, edit, backToAnalysis, leaveIntake } = useSession();
  const navigate = useNavigate();
  return report && <Intake {...{report,interests,state,set,flag}}
    edit={() => { leaveIntake(); edit(); }}
    back={backToAnalysis}
    plan={() => navigate('/plan')}/>;
}
