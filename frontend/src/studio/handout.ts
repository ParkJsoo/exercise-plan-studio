import { duration as time, schedule, techniques, type Session, type Week } from './week';
import { weekdays } from './intake';

export const stopping = [
  '통증·평소와 다른 숨참·두근거림·어지럼·가슴 불편 등 새 증상이나 제한이 있으면 즉시 멈추세요. 눈앞이 캄캄했다가 나아져도 신속히 진료받으세요. 평가와 재개 범위 확인 전에는 걷기도 보류하세요.',
  '갑작스러운 가슴 압박감·흉통·호흡곤란, 한쪽 힘 빠짐이나 말 이상(방금 호전 포함), 운동 중 방금 실신했거나 의식이 돌아오지 않는 등 응급 상황이 의심되면 즉시 구급차를 요청하세요. 직접 운전하지 마세요.',
];

export function reassess(w:Week) {
  const a=w.input.answers;
  const goal=!w.volume.length?'같은 평지에서의 말하기 강도와 회복을 살펴보세요.':
    a.goal==='근비대'?'같은 저항과 자세에서 남은 여유를 확인하세요.':
    a.goal==='일상 체력'?'같은 생활 과제에서 후반의 부담과 회복을 비교하세요.':
    a.goal==='체지방 관리'?'이어 간 시간과 유지하려던 수행을 함께 확인하세요.':'같은 방법으로 해낸 양과 피로를 비교하세요.';
  return [
    '직후와 다음 날 평소처럼 움직이고 증상이 없을 때만 이어 가세요. 단순 피로가 남으면 쉬고 회복 뒤 다음 예정일의 양을 줄이세요.',
    '시간이 부족하면 '+[w.volume.length?'준비 후 첫 동작 한 세트 이내로 줄이고 휴식이 길어지면 뒤 세트는 생략하세요.':'',
      w.walking?'평지 걷기는 중간 구간을 줄이고 가볍게 걸으세요.':''].filter(Boolean).join(' ')+' 정리할 시간도 없으면 쉬세요.',
    '일요일과 마지막 운동 다음 날에 실제 운동량, 피로와 장벽을 돌아보세요. '+goal+' 빠진 양을 몰아 하지 말고 계속 여유롭고 회복이 좋으면 다음 상담에서 한 가지만 조정하세요.',
  ];
}

function sessionLines(x:Session,w:Week) {
  const s=w.settings;
  if(x.type!=='저항') return [
    '같은 평지·짐으로 편하게 '+time(x.warm)+' → '+(x.moderate?'중강도 ':'가볍게 ')+time(x.work)+' → 천천히 '+time(x.cool),
    x.moderate?'대화는 되지만 노래는 어려운 정도예요. 몇 마디마다 숨을 골라야 하면 속도를 낮추세요. 가볍게 걸은 시간은 중강도에서 빼세요.':'노래할 수 있을 만큼 여유 있게 걸으세요.',
  ];
  return [
    schedule(w.input).place+' · 주변과 바닥, 도구 고정을 확인하고 편하게 제자리 걷기 '+time(x.warm),
    ...x.blocks.flatMap((b,i)=>[
      ...(i?['먼저 '+time(s.rest!)+' 쉬고 '+time(x.transfer)+' 동안 이동·준비']:[]),
      b.move+' · '+(b.kg?'핀 '+b.kg+' kg':'맨몸')+' · '+b.sets+'세트 × 최대 '+b.reps+'회'+(b.sets>1?' · 세트 사이 '+time(s.rest!)+' 휴식':''),
    ]),
    (x.exit?'전환 '+time(x.exit)+' → ':'')+(x.extra?'편한 걷기 '+time(x.extra)+' → ':'')+'느린 걷기로 정리 '+time(x.cool),
    '한 세트 예산 '+time(s.work!)+' · 본세트 합 '+time(x.work)+' · 휴식 합 '+time(x.rest)+' · 이동과 전환 '+time(x.transfer+x.exit),
  ];
}

// Explicit projection. The worker never receives the report, answers, quotes or prior drafts.
export function handout(w:Week,edition:number,updates:string[]) {
  const title='첫 주 운동안';
  const summary='주 '+time(w.total)+'   /   중강도 목표 '+time(w.moderate);
  const intro=[
    '저항운동 '+w.settings.liftDays.length+'일 · 평지 걷기 '+w.settings.walkDays.length+'일 '+time(w.walking)+' 중 가볍게 '+time(w.walking-w.moderate),
    ...w.volume.length?[w.volume.map(v=>v.move+' 주 '+v.sets+'세트 · 최대 '+v.reps+'회').join('    /    ')]:[],
    !w.volume.length?'최근 회복을 확인한 평지 걷기만 골랐어요. 저항운동은 빠져 있어요.':
      (w.input.answers.goal==='일상 체력'?'생활 속 움직임을 연습하려고':
      w.input.answers.goal==='근비대'?'근육을 키우고 싶어':
      w.input.answers.goal==='근육 유지'||w.input.answers.secondary==='근육 유지'?'근육을 유지하고 싶어':'활동을 이어 가려고')+
      ' 익숙하고 회복한 동작을 골랐어요. 전신 훈련이나 효과를 보장하지 않아요.',
    ...updates,
  ];
  const calendar=weekdays.map(day=>{
    const x=w.sessions.find(x=>x.day===day);
    const name=x?x.type==='저항'?x.blocks.map(b=>b.move+' '+b.sets+'세트').join(' · '):
      (x.type==='통근'?'통근 ':'')+'평지 걷기':'추가 운동 없음';
    return {day,name,time:x?time(x.total)+' / 상한 '+time(x.cap):''};
  });
  const groups:{days:string[];title:string;lines:string[]}[]=[];
  for(const x of w.sessions) {
    const title=(x.type==='저항'?'저항운동':'평지 걷기')+' · '+time(x.total);
    const lines=sessionLines(x,w);
    const same=groups.find(g=>g.title===title&&g.lines.join()===lines.join());
    if(same) same.days.push(x.day);
    else groups.push({days:[x.day],title,lines});
  }
  const methods=w.volume.map(({move})=>({title:move,lines:techniques[move].slice(1)}));
  return {title,summary,edition,intro,calendar,groups,methods,stopping,review:reassess(w)};
}
export type Handout=ReturnType<typeof handout>;
