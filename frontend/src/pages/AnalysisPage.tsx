import { useSession } from '../Session';
import { Explanation } from '../studio/ExplanationView';

export function AnalysisPage() {
  const { report } = useSession();
  return report && <Explanation report={report}/>;
}
