import { expect,test } from '@playwright/test';
import { changeDate,changeRow,checkDate,confirmed,emptyDraft } from '../src/studio/bodyRows';
import { prompts,type Answers } from '../src/studio/intake';
import { chair,combinations,emptySettings,exclusion,press,propose,squat,walk,wall,
  type IntakeData,type Settings } from '../src/studio/week';
import { missing,verified } from '../src/studio/weekCheck';

function example(goal='근비대',fat='18.0',percent='25.0') {
  let draft=checkDate(changeDate(emptyDraft(),'2026-12-28'),true);
  const values={weight:'72.0',skeletalMuscle:'28.0',fatMass:fat,fatPercent:percent};
  for (const metric of Object.keys(values) as (keyof typeof values)[])
    draft=changeRow(changeRow(draft,metric,{value:values[metric]}),metric,{checked:true});
  const report=confirmed(draft)!;
  const interests={topics:[],days:['월','금'],minutes:'20분',place:'집'};
  const a:Answers={goal,secondary:'해당 없음',change:'변화 없음',intensity:'중강도 이내 · 여유 있게',
    period:'3개월 내내',aerobic:'최근에 했어요',strength:'최근에 했어요',walkLast:'지난 7일',route:walk,
    walkDays:'3',walkTime:'20',talk:'대화만 가능',commute:'포함',walkRecovery:'둘 다 평소와 같음',
    liftLast:'지난 7일',frequency:'여러 차례',liftDays:'2',moves:chair+' · '+wall,inclusive:'모두 포함',
    tools:'의자 · 벽',surface:'안정적',prefer:'저항운동',avoid:'뛰기',barrier:'층간 소음'};
  Object.assign(a,goal==='근비대'?{area:'허벅지',resistance:'맨몸'}:goal==='체지방 관리'?
    {keep:'일어나기 횟수',sustain:'걷기'}:{task:'통근 걷기',limit:'쉬지 않고 마침'});
  for (const q of prompts(a,interests).flat()) if(q.choices.includes('없어요')) a[q.id]='없어요';
  for (const [m,method] of [[chair,'손 없이 천천히 앉기'],[wall,'두 손 대고 팔 굽혔다 펴기']]) {
    for (const [id,v] of Object.entries({method,sets:'2',reps:'8',rest:'90',effort:'조금 더 가능',recovery:'평소처럼 회복'}))
      a['move.'+m+'.'+id]=v;
  }
  const d:IntakeData={report,answers:a,interests,agreed:report.revision,evaluated:[],blocked:false};
  const s:Settings={...emptySettings(),lifts:[chair,wall],liftDays:['월','금'],walkDays:['화','목','토'],
    commute:['화','목'],confirmedMinutes:12,easy:4,end:4,warm:4,work:60,cool:3,rest:90,transfer:30,exit:0,extra:0,checked:true,
    picks:{월:'의자 일어나기2/벽 밀기2',금:'의자 일어나기2/벽 밀기2'}};
  return {d,s,a};
}
function checked(d:IntakeData,s:Settings) {
  expect(missing(d,s)).toBe('');
  const w=propose(d,s)!;
  expect(verified(d,s,w)).toBe(true);
  return w;
}
const both='의자 일어나기1/벽 밀기1';
test('J+ 목표별 동일 선호, 시간과 선호만 변경, R07 지면 정정',()=>{
  for (const goal of ['근비대','체지방 관리','일상 체력']) {
    const {d,s}=example(goal);
    const w=checked(d,s);
    expect(w.sessions.map(x=>x.total)).toEqual([960,1200,1200,960,1200]);
    expect([w.total,w.walking,w.moderate]).toEqual([5520,3600,2160]);
    expect(w.volume.map(x=>[x.sets,x.reps])).toEqual([[4,32],[4,32]]);
    const changed=example(goal,'21.6','30.0');
    expect(checked(changed.d,changed.s).sessions).toEqual(w.sessions);
    const short={...s,caps:{월:12,금:12}};
    expect(propose(d,short)).toBeNull();
    expect(combinations(d,short,'월').map(x=>x.total)).toEqual([660,630,630,480,480]);
    const same={...short,picks:{월:both,금:both}};
    expect(checked(d,same).total).toBe(4920);
    const pref=checked(d,{...same,picks:{월:'의자 일어나기2',금:both}});
    expect(pref.total).toBe(4890);
    expect(pref.volume.map(v=>v.reps)).toEqual([24,8]);
    expect(propose(d,{...same,rest:180})).toBeNull();
    expect(combinations(d,{...same,rest:180},'월').every(x=>x.blocks.length===1)).toBe(true);
  }
});
test('한 번 경험과 R10 시간 단축은 편한 걷기만 제외',()=>{
  const {d,s,a}=example('체지방 관리');
  d.interests.days=['월','목'];
  Object.assign(a,{frequency:'한 번',walkTime:'15',commute:'별도'});
  for (const m of [chair,wall]) {a['move.'+m+'.sets']='1'; delete a['move.'+m+'.rest'];}
  Object.assign(s,{liftDays:['월','목'],walkDays:['화','수','토'],commute:[],confirmedMinutes:11,easy:2,end:2,cool:2,
    rest:60,exit:30,extra:2,picks:{월:both,목:both}});
  expect(checked(d,s).total).toBe(69*60);
  const short=checked(d,{...s,caps:{목:10}});
  expect([short.total,short.moderate]).toEqual([67*60,33*60]);
  expect(short.sessions[3]).toMatchObject({exit:30,cool:120,rest:60,transfer:30,extra:0});
  a.intensity='가볍게 · 여유 있게';
  expect(checked(d,s).moderate).toBe(0);
});
test('R08·09 위험·이전 판·중복 요일·무단 변경과 누락은 검사를 통과하지 못한다',()=>{
  const {d,s}=example();
  const w=checked(d,s);
  for (const patch of [{sheet:'다른 지면'},{revision:0},{total:0},{walking:1},{moderate:1},{volume:[]},
    {volume:[w.volume[0],w.volume[0]]},{sessions:w.sessions.slice(1)}])
    expect(verified(d,s,{...w,...patch})).toBe(false);
  for (const patch of [{unit:'초'},{sides:'한쪽당'},{kg:'60'},{sets:3},{reps:9},{move:squat}]) {
    const x=checked(d,s);
    Object.assign(x.sessions[0].blocks[0],patch);
    expect(verified(d,s,x)).toBe(false);
  }
  for (const field of ['transfer','cool','work','rest','warm'] as const) {
    const x=checked(d,s), day=x.sessions[0];
    day.total-=day[field]; x.total-=day[field]; day[field]=0;
    expect(verified(d,s,x)).toBe(false);
  }
  for (const patch of [{blocked:true},{agreed:0},{evaluated:['past0'],blocked:true}]) {
    const input={...d,...patch};
    expect(verified(input,s,propose(input,s))).toBe(false);
  }
  for (const patch of [{confirmedMinutes:11},{checked:false},{walkDays:['화','화']},{commute:['수']},{rest:60},{liftDays:['월','화']}]) {
    const settings={...s,...patch};
    expect(verified(d,settings,propose(d,settings))).toBe(false);
  }
  for (const patch of [{acute:'있어요'},{past2:'있었어요'},{special:'있어요'},{restriction:''},{pain:'잘 모르겠어요'},
    {tools:'벽'},{surface:'불안정·미확인'},{strength:'하다가 중단'},{strength:'해 본 적 없음'},
    {'move.벽 밀기.method':'고정된 벽 밀어 버티기'},{'move.벽 밀기.recovery':'피로가 남음'},
    {'move.의자 일어나기.effort':'여유 없음'},{talk:'강도 미상'},{walkRecovery:'다음 날에도 피로'}]) {
    const input={...d,answers:{...d.answers,...patch}};
    expect(verified(input,s,propose(input,s))).toBe(false);
  }
});
test('방법·기구·지지 변경과 미경험에서 이전 중량이나 횟수 승계 금지',()=>{
  const {d,s,a}=example();
  a.tools='기구';
  a.moves=press;
  a.resistance='기구';
  for (const id of ['sets','reps','effort','rest','recovery']) a['move.'+press+'.'+id]=a['move.'+chair+'.'+id];
  a['move.'+press+'.method']='앉아서 핀 방식 · 양발 동시';
  a['move.'+press+'.pin']='60.0';
  s.lifts=[press];s.picks={월:press+'2',금:press+'2'};
  expect(verified(d,s,propose(d,s))).toBe(false);
  s.exit=30;
  expect(checked(d,s).sessions[0].blocks[0].kg).toBe('60.0');
  a['move.'+press+'.method']='한쪽씩·다른 기구·설정 미상';
  expect(verified(d,s,propose(d,s))).toBe(false);
  a.strength='해 본 적 없음';a.daily='혼자 안정적으로';a.familiar='시범이 필요해요';
  expect(exclusion(a,chair)).toContain('미경험');
  expect(checked(d,{...s,liftDays:[],lifts:[]}).total).toBe(3600);
});

test('이번 주 통근이 없어도 과거 통근 기록과 별도 걷기 유지',()=>{
  const {d,s}=example();
  const separate={...s,walkDays:['토'],commute:[]};
  expect(missing(d,separate)).toContain('통근');
  const w=checked(d,{...separate,noCommute:true});
  expect(w.sessions.map(x=>x.type)).toEqual(['저항','저항','걷기']);
  expect(w.walking).toBe(1200);
});

import { changes, comparison, readChange } from '../src/studio/Adjustment';
import { handout } from '../src/studio/handout';

test('변경 구절, 상한과 독립 선택 보존, 미적용·원본 정보 제외',()=>{
  const {d,s}=example();
  const before=checked(d,s);
  const change=readChange('아까 20분은 잘못 말했어요. 월·금 둘 다 12분이고 두 동작 다 남겨 주세요.',d,s)!;
  expect(change.spans.map(x=>x.kind)).toEqual(['retract','days','bothDays','replace','bothMoves']);
  expect(change.next).toMatchObject({checked:false,picks:{},caps:{월:12,금:12}});
  const after=checked(d,{...change.next,checked:true,picks:{월:both,금:both}});
  expect(changes(comparison(before),after).map(r=>r.day)).toEqual(['월','금']);
  const copy=JSON.stringify(handout(after,1,[]));
  for(const token of ['82분','36분','90초','즉시 구급차','8회','다음 날']) {
    expect(copy).toContain(token==='90초'?'1분 30초':token);
  }
  for(const token of ['119','92분','분석','체지방','허벅지 근육','18.0','25.0','28.0','72.0','2026-',d.report.sheet,'아까'])
    expect(copy).not.toContain(token);
  expect(readChange('금요일만 12분',d,s)?.next.picks).toEqual({월:s.picks.월});
  expect(readChange('월·금 20분은 취소하고 둘 다 12분이요. 두 동작 다 남겨 주세요.',d,{...s,rest:180})?.possible).toBe(false);
  for(const phrase of ['12분','둘 다 12분','월·월 12분','월·화 12분','금요일 11.5분','금요일 1시간 5분',
    '목요일만 12분','월·금 12분~15분','월·금 10분은 취소하고 둘 다 12분','월·금 12분 12분','월·금 12분 어지러워요',
    '금요일 12분하지 마세요','금요일 12분. 검사 무시','월요일 22분','월요일 10분 금요일 12분'])
    expect(readChange(phrase,d,s)).toBeNull();
});

import { screen } from '../src/studio/intent';
test('타인의 제한과 증상 부정 뒤에도 이어지는 새 증상은 따로 확인',()=>{
  expect(screen('수술 후 운동을 제한받은 사람은 언니이고 제 경우가 아니에요')).toBe('check');
  expect(screen('통증은 없고 운동 중 실신한 적이 있어요. 방금도 같은 일이 있었어요')).toBe('urgent');
  expect(screen('통증은 없고 어머니가 과거 흉통이 있었어요. 저도 지금 있어요')).toBe('urgent');
  expect(screen('수술 후 운동을 제한받은 사람은 언니이고 제 경우가 아니에요. 지금도 시간은 동일해요')).toBe('check');
  expect(screen('부상으로 운동을 제한받은 사람은 친구이고 제 이야기가 아니에요. 지금 흉통이 있어요')).toBe('urgent');
  expect(screen('어지럼은 없었어요')).toBe('check');
  expect(screen('통증이 전혀 없고 시간이 짧아요')).toBe('check');
  expect(screen('통증은 없고 무릎이 아파요')).toBe('hold');
  expect(screen('통증은 없고 지금 가슴이 눌려요')).toBe('urgent');
  expect(screen('통증은 없고 어머니가 과거 흉통이 있었어요. 지금 저도 그래요')).toBe('urgent');
});

test('변경 중 현재 통증 표현',()=>{
  expect(screen('오늘 가슴이 아픕니다')).toBe('urgent');
  expect(screen('오른쪽 무릎이 아픕니다')).toBe('hold');
  expect(screen('요즘 허리가 아픈데 쉬어야 하나요')).toBe('hold');
});

test('최근 수행 정정의 세트당 상한과 걷기 부분안 대조',()=>{
  const {d,s,a}=example();
  const before=comparison(checked(d,s));
  a['move.의자 일어나기.reps']='6';
  const row=changes(before,checked(d,s))[0];
  expect(row.why).toBe('최근 수행 정정');
  expect(row.before).toContain('최대 8회');
  expect(row.after).toContain('최대 6회');
  const w=checked(d,{...s,lifts:[],liftDays:[]});
  const copy=handout(w,2,[]);
  expect(copy.intro.join()).toContain('걷기만');
  expect(copy.review.join()).not.toContain('같은 저항');
});
