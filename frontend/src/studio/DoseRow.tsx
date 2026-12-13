import type { Exercise } from './model';
import { sideOf } from './sideMovement';

/** A second view of the current draft. The detail form owns all non-standard prescriptions. */
export function DoseRow({exercise, index, edit, compare}:{
  exercise:Exercise; index:number;
  edit:(patch:Partial<Exercise>)=>void; compare:()=>void;
}){
  const name=(index+1)+'번 '+(exercise.name || '이름 미확인 운동');
  const field=(key:'sets'|'reps'|'minutes'|'restSeconds',label:string,unit:string)=>{
    const value=exercise[key];
    return <label className={'dose-'+key}>
      <span>{unit}</span>
      <input type="number" inputMode={key==='minutes' || key==='restSeconds'?'decimal':'numeric'}
        aria-label={name+' '+label} min={key==='sets'||key==='reps'?1:0}
        step={key==='minutes'||key==='restSeconds'?'any':1}
        placeholder="미입력" value={value??''} onFocus={e=>e.currentTarget.select()}
        onChange={e=>edit({[key]:e.target.value===''?null:Number(e.target.value)})}/>
    </label>;
  };
  return <div className="dose-row" role="group" aria-label={name+' 빠른 편집'}>
    {sideOf(exercise) ? <span className="dose-special">상세에서 좌우·수행 조건 편집</span> :
      <>{exercise.kind==='resistance'?<>
        {field('sets','세트','세트')}
        {field('reps','세트당 반복','반복 (회)')}
      </>:field('minutes','시간 (분)','시간 (분)')}
      {field('restSeconds','휴식 (초)','휴식 (초)')}</>}
    <button type="button" aria-label={name+' 대안 보기'} onClick={compare}>대안</button>
  </div>;
}
