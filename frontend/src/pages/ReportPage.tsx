import { useNavigate } from 'react-router';
import { useSession } from '../Session';
import { BodyInput } from '../studio/BodyInput';
import { edition } from '../studio/explanation';

export function ReportPage() {
  const { draft, setDraft, file, replaceFile, setReview } = useSession();
  const navigate = useNavigate();
  return <BodyInput {...{draft,setDraft,file,replaceFile}}
    onConfirm={({sheet,revision}) => {
      setReview({sheet,revision,edition});
      navigate('/analysis');
    }}/>;
}
