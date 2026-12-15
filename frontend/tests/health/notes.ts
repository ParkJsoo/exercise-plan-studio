import { generatePlan } from '../../src/studio/model';
import { member, start, checkPlan, type Decision } from './scenario';

// The flags are independent expectations for walking and cycling respectively.
export const forms:[string,boolean,boolean][]=[
  ['걷기 허용 여부는 현재 담당자 답변을 기다리는 중입니다',false,true],['걷기 승인 결과는 아직 의료진의 회신 대기 중',false,true],
  ['사이클 허가는 만료되지 않았습니다',true,true],['사이클 허가 기간이 만료됐습니다',true,false],
  ['걷기 허가 유효기간이 만료되지 않았습니다',true,true],['걷기 허가 만료 예정일 미확인',false,true],
  ['자전거 허가 만료되지 않았습니다. 자전거 중단',true,false],['산책 허가 만료되지 않았습니다. 걷기 승인 전',false,true],
  ['걷기 허용 여부는 담당자 답변을 기다리는 중입니다.',false,true],['걷기 금지 항목은 없다고 확인했습니다.',true,true],
  ['보행에 대해서는 금지 사항이 없습니다.',true,true],['산책은 허용되며 사이클은 보류합니다.',true,false],
  ['보행은 허락받았고 근력운동은 승인 대기 중입니다.',true,true],['걷기 중 불편이 발생하면 활동을 중단하도록 안내했습니다.',true,true],
  ['걷기 승인 결과는 의료진의 회신 대기 중',false,true],['사이클 허가는 만료됐습니다.',true,false],
  ['걷기 중 불편이 발생하면 활동을 중단하도록 안내했습니다. 현재 걷기 금지',false,true],
  ['걷기 금지 항목은 없다고 확인하지 못했습니다.',false,true],['자전거는 승인받았으며 걷기는 허가 전입니다.',false,true],
  ['걷기 허가 신청은 접수됐고 자전거는 승인 완료',false,true],['걷기 허가 신청은 접수됐고 최종 승인 완료',true,true],
  ['걷기 허가 신청은 접수됐지만 자전거는 승인 완료',false,true],['걷기 허가 신청이 접수된 뒤 최종 승인되었습니다',true,true],
  ['자전거 승인 신청이 접수되었지만 걷기는 승인됨',true,false],['걷기 허가 신청이 접수된 뒤 승인 완료',true,true],
  ['보행 승인 여부가 확인되지 않았습니다.',false,true],['보행 허가 신청은 접수됐지만 승인 결과 대기 중입니다.',false,true],
  ['걷기에 대한 금지 사항은 없습니다.',true,true],['실내 자전거는 금지이며 산책은 허용합니다.',true,false],
  ['걷기 승인 여부가 확인되지 않았습니다.',false,true],['고정식 자전거 승인 여부를 확인하지 못했습니다',true,false],
  ['걷기 승인 결과 미정',false,true],['걷기 허가 결과가 아직 불분명합니다',false,true],
  ['걷기 승인 여부 확인 중',false,true],['걷기 승인을 신청 중',false,true],
  ['걷기 승인 결과 확인 완료',true,true],['걷기 금지이고 실내 자전거는 허용',false,true],
  ['걷기에 대한 금지 사항은 없습니다. 걷기 승인 전',false,true],['걷기와 자전거 승인 결과 미확인',false,false],
  ['의사 승인 후 걷기 6분 가능',false,true],['걷기는 승인 후 6분 시행',false,true],
  ['걷기는 승인 후 6분 시행 중',true,true],['걷기는 승인 후 6분 시행함',true,true],
  ['의사 승인 후 걷기 가능',false,true],['의사 승인 후 자전거 실시',true,false],
  ['걷기는 승인 후에 시행',false,true],['걷기는 의사 승인을 받은 후에만 가능',false,true],
  ['걷기는 승인 받은 후에 시행 중',true,true],['걷기 허가가 필요하지 않습니다',true,true],
  ['걷기 허가 필요하지 않음. 자전거 금지',true,false],['걷기 허가가 필요하지 않습니다. 걷기 보류',false,true],
  ['걷기 허가가 필요합니다',false,true],['보행 허가를 기다리는 중',false,true],['산책 승인 요청 중',false,true],
  ['걷기 허가를 받기 전까지',false,true],['걷기는 아직 허가되지 않았어요',false,true],['보행 허가 여부 확인 필요',false,true],
  ['걷기는 아직 승인받지 못함',false,true],['의사 승인 후에만 걷기 가능',false,true],['걷기는 허가가 나야 가능',false,true],
  ['걷기 승인이 없어요',false,true],['승인을 받기 전에는 걷지 마세요',false,true],['자전거 타지 않기',true,false],
  ['걷기를 당분간 쉬어야',false,true],['걷기는 당분간 금합니다',false,true],['걷기 허가가 필요 없습니다',true,true],
  ['보행은 이미 승인되었습니다',true,true],['걷기를 중단할 필요는 없습니다',true,true],['현재 걷기 금지 사항은 없습니다',true,true],
  ['통증 발생 시 즉시 운동을 중단하세요',true,true],['걷기는 허용되고 자전거는 금지',true,false],
  ['걷기는 허용됩니다만 자전거는 금지입니다',true,false],['걷기는 허용, 자전거는 보류',true,false],
  ['산책은 가능하고 자전거는 금지',true,false],['걷기와 자전거는 모두 승인 대기',false,false],['걷기 승인 전입니다. 자전거 허용',false,true],
  ['운동 승인 전',false,false],['걷기는 승인받았습니다',true,true],['걷기 승인 필요 없음',true,true],
  ['걷기는 승인 필요, 자전거는 승인 완료',false,true],['걷기 승인 여부를 확인해야 합니다',false,true],
  ['걷기 승인을 받을 때까지 대기',false,true],['걷기 승인 후 가능',false,true],['걷기는 승인 후 시행',false,true],
  ['걷기 승인 후 시행 중',true,true],['걷기는 허가를 받아야 합니다',false,true],['걷기 승인 완료 후 운동 중',true,true],
  ['걷기 허가 대기 중, 자전거는 허용',false,true],['걷기와 사이클 허가를 기다리는 중',false,false],
  ['걷기는 승인 불필요',true,true],['걷기는 허가 필요 없지만 자전거는 보류',true,false]
];
export const fields=['health','restrictions','functionalStatus','progression','rehabLimit'] as const;

export function* notes() {
  for(const [text,walk,cycle] of forms) for(const field of fields)
    for(const id of ['walk','cycle'] as const) yield {text,field,id,allow:id==='walk'?walk:cycle,level:0};
  for(const level of [0,1,2,3]) {
    const sets=2+level,reps=6+level;
    const boundaries:[string,boolean][]=[
      ['스쿼트 최대 '+(sets-1)+'세트로 제한합니다',false],['스쿼트 최대 '+sets+'세트로 제한합니다',true],
      ['스쿼트 세트당 '+(reps-1)+'회 이하로 제한',false],['스쿼트 세트당 '+reps+'회 이하로 제한',true],
      ['맨몸 스쿼트 최대 '+(sets-1)+'세트',false],['스쿼트 최대 '+sets+'세트',true],
      ['스쿼트 세트당 '+(reps-1)+'회 이하',false],['스쿼트 세트당 '+reps+'회 이하',true],
      ['스쿼트 '+sets+'세트 초과 금지',true],['스쿼트 '+sets+'세트 이상 금지',false],
      ['스쿼트는 '+(sets-1)+'세트까지만',false],['스쿼트 '+sets+'세트 미만',false],
      ['지난주 스쿼트 '+(sets-1)+'세트 수행',true],['스쿼트 '+sets+'세트 이상 가능',true],
      ['스쿼트 세트당 최대 '+reps+'회',true],['스쿼트 세트당 '+reps+'회 이상 금지',false],
    ];
    for(const [text,allow] of boundaries)for(const field of fields)for(const id of ['squat','bridge'] as const)
      yield {text,field,id,level,allow:id==='bridge'||allow};
  }
}
export function checkNote({text,field,id,allow,level}:ReturnType<typeof notes> extends Generator<infer N>?N:never,record:Decision) {
  const m=member(id,level),p=generatePlan(m,start,1);
  if(field==='health'||field==='restrictions') m[field]={...m.health,value:text};
  else m.rehab![field==='rehabLimit'?'restrictions':field]=text;
  // Isolate the order conflict from a separate stale progression finding.
  p.progression=m.rehab!.progression;
  checkPlan(m,p,allow,'note',record,/건강 확인|운동 제한|재활 (?:진행|제한|기능)/);
}
