import { useEffect, useRef } from 'react';
import { CircleAlert } from 'lucide-react';
import './inputFeedback.css';

type Props = {
  id: string;
  title: string;
  message: string;
  action: string;
  onAction: () => void;
};

export function InputFeedback({id, title, message, action, onAction}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.scrollIntoView({block: 'nearest'});
  }, [message]);
  return <div className="input-feedback" ref={panel}>
    <CircleAlert size={19} aria-hidden="true"/>
    <p id={id} role="status" aria-atomic="true"><b>{title}</b> {message}</p>
    <button type="button" onClick={onAction}>{action}</button>
  </div>;
}
