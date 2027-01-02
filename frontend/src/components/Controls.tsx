import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react';

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary'|'secondary'|'soft'|'quiet';
};

export function Button({variant='secondary',className='',...props}:ButtonProps) {
  return <button type="button" {...props} className={['action',variant,className].join(' ').trim()}/>;
}

export function Actions({className='', ...props}:ComponentPropsWithoutRef<'div'>) {
  return <div {...props} className={'button-row '+className}/>;
}

export function PageActions({children}:{children:ReactNode}) {
  return <nav className="page-actions" aria-label="단계 이동">{children}</nav>;
}

export function Choices({children, label}:{children:ReactNode;label?:string}) {
  return <div className="options" role={label ? 'group' : undefined} aria-label={label}>{children}</div>;
}

export function Checkbox({children,...props}:Omit<ComponentPropsWithoutRef<'input'>,'type'>) {
  return <label className="check"><input {...props} type="checkbox" autoComplete="off"/>{children}</label>;
}

export function FieldError({id,children}:{id:string;children?:ReactNode}) {
  return children ? <div id={id} className="field-error" role="alert">{children}</div> : null;
}

type ControlProps<T extends 'select'|'textarea'|'input'> =
  ComponentPropsWithoutRef<T> & {error?:string;unit?:string};

function useFeedback(error?:string, description?:string) {
  const id=useId();
  return {
    props:{
      'aria-invalid':!!error,
      'aria-describedby':[description,error && id].filter(Boolean).join(' ') || undefined,
    },
    message:<FieldError id={id}>{error}</FieldError>,
  };
}

export function ValidatedInput({error,unit,...input}:ControlProps<'input'>) {
  const {props,message}=useFeedback(error,input['aria-describedby']);
  return <div className="control">
    <div className="entry">
      <input {...input} {...props} autoComplete="off"/>
      {unit && <span>{unit}</span>}
    </div>
    {message}
  </div>;
}

export function TextArea({error,...input}:ControlProps<'textarea'>) {
  const {props,message}=useFeedback(error,input['aria-describedby']);
  return <>
    <textarea rows={3} {...input} {...props} autoComplete="off" spellCheck={false}/>
    {message}
  </>;
}

export function Select({error,...input}:ControlProps<'select'>) {
  const {props,message}=useFeedback(error,input['aria-describedby']);
  return <>
    <select {...input} {...props} autoComplete="off"/>
    {message}
  </>;
}

type FileProps = {name:string;label:string;hint:string;accept:string;onPick:(file:File)=>void};
export function FilePicker({name,label,hint,accept,onPick}:FileProps) {
  return <label className="file-picker">
    <span>{label}</span>{hint}
    <input aria-label={name} type="file" accept={accept} onChange={event=>{
      const file=event.target.files?.[0];
      event.target.value='';
      if(file) onPick(file);
    }}/>
  </label>;
}
