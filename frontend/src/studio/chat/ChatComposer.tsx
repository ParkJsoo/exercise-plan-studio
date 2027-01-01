import { useId, useRef, type ReactNode } from 'react';
import { InputFeedback } from '../ui/InputFeedback';
import { questionIssue, type InputIssue } from './question';

type Props = {
  value: string;
  label: string;
  caption?: string;
  placeholder: string;
  sendLabel: string;
  sendContent?: ReactNode;
  cancelLabel: string;
  busy: boolean;
  disabled?: boolean;
  hidden?: boolean;
  pendingText?: string;
  status: string;
  rejection?: InputIssue;
  className?: string;
  onChange: (value: string) => void;
  onSend: (value: string) => void;
  onCancel: () => void;
};

export function ChatComposer({
  value, label, caption, placeholder, sendLabel, sendContent, cancelLabel, busy, disabled,
  hidden, pendingText = '질문에 맞는 설명을 고르고 있어요.', status, rejection,
  className = '', onChange, onSend, onCancel,
}: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const issue = questionIssue(value) ?? rejection;
  const blocked = disabled || hidden || busy || !value || !!issue && issue.kind !== 'unrecognized';
  const feedbackId = id + '-feedback';
  const notice = busy ? pendingText : status;
  return <>
    {caption && <label htmlFor={id}>{caption}</label>}
    <form className={'chat-composer ' + className} hidden={hidden}
      onSubmit={event => {
        event.preventDefault();
        if (!blocked) onSend(value);
      }}>
      <input id={id} type="text" ref={input} aria-label={label} autoComplete="off"
        aria-invalid={issue ? true : undefined} aria-describedby={issue ? feedbackId : undefined}
        value={value} readOnly={busy} placeholder={placeholder}
        onKeyDown={event => {
          if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
        }}
        onChange={event => onChange(event.target.value)}/>
      {busy ? <button key="cancel" type="button" onClick={onCancel}>{cancelLabel}</button> :
        <button key="send" type="submit" className="primary" aria-label={sendLabel} disabled={blocked}>
          {sendContent ?? sendLabel}
        </button>}
    </form>
    {issue && !hidden ? <InputFeedback id={feedbackId} title="아직 반영하지 않았어요."
      message={issue.message + (rejection && status ? ' ' + status : '')}
      action="입력 지우기" onAction={() => {onChange(''); input.current?.focus();}}/> :
      notice && <p role="status">{notice}</p>}
  </>;
}
