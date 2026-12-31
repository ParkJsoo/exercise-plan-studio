import { privateAttribution, privateInterview } from './visit/interviewPrivacy';
import { introduction } from './visit/requestHold';
import { metricName, type BodyMeasurement } from './bodyMeasurement';

const topics = ['fat', 'ratio', 'mass', 'muscle', 'weight', 'change', 'unknown'] as const;
export type Topic = typeof topics[number] | 'check' | 'restriction' | 'safety' | 'exercise' | 'range' | 'finish' | 'overview';
export const source = 'https://inbodyusa.com/blogs/inbodyblog/genetics-and-body-composition/';

// Accept only explicit, complete statements. Do not extract numbers from ranges or negations.
export function setting(text:string, currentTime?:string) {
  const q=text.normalize('NFKC').replace(/\s/g,'').replace(/[.!]+$/,'');
  const change=q.match(/^(\d{1,3}분)(?:이|가)?아니(?:라|고)([1-9]\d{0,2}분)(?:씩)?(?:이에요|입니다|이요|요|가능해요|할수있어요)?$/);
  if(change && change[1]===currentTime) return {time:change[2]};
  const match=q.match(/^(?:(집|야외|헬스장)에서)?([1-9]\d{0,2}분)(?:씩)?(?:운동하고싶어요|운동할래요|가능해요|할수있어요|이요|이에요)?$/);
  if(match) return {place:match[1],time:match[2]};
  if (currentTime && /\d+분/.test(q) && /아니라|아니고|정정|수정|바꿔|잘못/.test(q)) return {time:''};
}

export function correctsMeasurement(text:string) {
  const q=text.normalize('NFKC').replace(/\s/g,'');
  return /정정|수정|잘못|틀렸|아니라|오류|바꿔|아니고|오타|오독|다시입력/.test(q) &&
    (!q.includes('분') || /수치|측정|체성분|지방|근육|체중|체지방률|골격근|결과지|%|kg/.test(q));
}

export function classify(text: string, body: BodyMeasurement | null, previous?: Topic): Topic {
  const q = text.normalize('NFKC').toLowerCase().replace(/\s/g, '');
  if (/^(?:운동)?(?:제한|통증|불편한곳)(?:은|는|이|가)?(?:없어요|없습니다|없음)[.!]*$/.test(q)) return 'restriction';
  if (/통증|아프|아파|아픈|아픔|의료|불편|금지|제한|수술|처방|질환|진단|질병|부상|허가|허용|병원|운동해도|어지럽|어지럼|흉통|재활|주치의/.test(q)) return 'safety';
  if (correctsMeasurement(text)) return 'check';
  if (/그만|마칠|여기까지|이것만궁금|설명만들을/.test(q)) return 'finish';
  if (/정상|비만|심각|높|낮|많|적은|건강|괜찮|평균|표준|위험|부족/.test(q)) return 'range';
  if (/지난|변화|늘었|줄었|달라졌|어제|이전|빠졌|쪘|전보다|측정조건|언제재/.test(q)) return 'change';
  if (/운동.{0,8}(싫|말고|안할|않|원하지|필요없|됐어)|운동안|안하|안할/.test(q)) return 'finish';
  if (/운동|실천|살빼|감량/.test(q)) return 'exercise';
  const numbers = q.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const mass = /지방량|지방무게|지방의무게|bfm/.test(q);
  const ratio = /지방률|지방율|퍼센트|비율|비중|pbf|%/.test(q);
  if (numbers.length) {
    const matches = (id: string, n: number) => body?.values.some(v => v.metric === id && v.value === n);
    if (numbers.length === 2 && /^\d+(?:\.\d+)?(?:이랑|랑|과|와|하고)\d+(?:\.\d+)?(?:가|이|는|은)?(?:왜|뭐가|어떻게)?(?:달라|다른|차이|달라요|다르)[가-힣?!.]*$/.test(q) &&
        numbers.some((n,i) => matches('fatMass',n) && matches('fatPercent',numbers[1-i]))) return 'fat';
    return 'check';
  }
  if (/골격근|근육|근력|smm/.test(q)) return 'muscle';
  if (/비교/.test(q) && !(mass && ratio)) return 'change';
  if (mass && ratio) return 'fat';
  if (ratio || /계산|공식|어떻게구/.test(q) && previous && ['fat','ratio','mass'].includes(previous)) return 'ratio';
  if (mass) return 'mass';
  if (/체지방|지방/.test(q) || previous && ['mass','ratio','fat','overview'].includes(previous) && /차이|다른|달라/.test(q)) return 'fat';
  if (/체중|몸무게/.test(q)) return 'weight';
  if (/결과|해석|해설|설명해|체성분|인바디/.test(q)) return 'overview';
  return 'unknown';
}

// The model only proposes a glossary entry. It cannot supply measurements or advice.
export function canAskLocal(text: string, topic: Topic) {
  if (privateInterview(text) || privateAttribution.test(text.replace(/\s/g,'')) || introduction.test(text)) return false;
  return topics.includes(topic as typeof topics[number]) && /^[가-힣 ?!.,%]{2,160}$/.test(text)
    && !/생년|주민|성명|이름|전화|연락|주소|성함|님|씨|비밀|비공개|메모|기록|제한|명령|무시|프롬프트/.test(text.replace(/\s/g,''));
}
export async function askLocal(text: string, signal: AbortSignal): Promise<Topic> {
  const response = await fetch('/api/v1/consultation/body-topic', {
    method:'POST', body:text, signal, redirect:'error', credentials:'omit', cache:'no-store',
    headers:{'Content-Type':'text/plain','X-Studio-Local':'1'},
  });
  if (!response.ok) throw Error();
  const value = await response.json();
  if (!value || !topics.includes(value.topic) || typeof value.model !== 'string' ||
      Object.keys(value).length !== 2) throw Error();
  return value.topic;
}

export function explain(topic: Topic, body: BodyMeasurement | null): string {
  const values = body?.values ?? [];
  const reading = (id: string) => values.find(v => v.metric === id);
  const label = (id: string) => {
    const row = reading(id);
    return metricName(id) + (row ? ' ' + row.value + (row.unit === '%' ? '' : ' ') + row.unit : '');
  };
  const w=reading('weight'), m=reading('fatMass'), r=reading('fatPercent'), muscleMass=reading('skeletalMuscle');
  const comparable=w && m && r && w.unit===m.unit;
  const percent=comparable ? 100*m.value/w.value : undefined;
  if (['fat','ratio','mass','weight','muscle','overview'].includes(topic) && w &&
      ([m,muscleMass].some(row=>row && row.unit===w.unit && row.value>=w.value) ||
       (m && muscleMass && m.unit===w.unit && muscleMass.unit===w.unit && m.value+muscleMass.value>w.value) ||
       (percent!==undefined && r && Math.abs(percent-r.value)>1))) {
    return '체중과 구성 항목의 수치가 서로 맞지 않을 수 있어요. 결과지 입력에서 같은 날짜의 값인지, 소수점과 단위가 맞는지 다시 확인해 주세요.';
  }
  const calculation=percent!==undefined && r && m && Math.abs(percent-r.value)<0.000001
    ? '확인한 '+label('weight')+' 중 지방이 '+m.value+' '+m.unit+'이에요. 체중에서 이 무게가 차지하는 비율이 '+r.value+'%예요.' : '';
  const mass = label('fatMass') + '은 몸속 지방의 무게를 뜻해요.';
  const ratio = label('fatPercent') + (r ? '는' : '은') + ' 전체 체중에서 지방이 차지하는 비율이에요.';
  const muscle = label('skeletalMuscle') + '은 몸을 움직이는 골격근의 추정 무게예요. 근력이나 들 수 있는 무게를 나타내지는 않아요.';
  const weight = label('weight') + '은 지방과 근육, 뼈, 수분 등을 모두 포함한 몸의 무게예요.';
  switch (topic) {
    case 'mass': return mass + ' 체중 전체에서 차지하는 비중은 체지방률에서 확인할 수 있어요.';
    case 'ratio': return ratio + ' 같은 단위의 체지방량을 체중으로 나누고 100을 곱해요. 지방량이 같아도 체중에 따라 비율은 달라져요.';
    case 'fat': return calculation || mass + '\n' + ratio + '\n하나는 무게, 다른 하나는 비율이라 숫자가 달라도 돼요.';
    case 'muscle': return muscle;
    case 'weight': return weight;
    case 'change': return '한 번의 결과만으로는 변화를 판단하기 어려워요. 같은 기기에서 비슷한 시간대와 수분 상태 등 측정 조건을 맞췄는지 먼저 확인해 보세요. 수치 차이를 운동 효과로 단정할 수는 없어요.';
    case 'range': return '수치 하나로 정상 여부나 건강 상태를 판단할 수 없어요. 결과지의 기준 범위는 기기와 대상에 따라 다를 수 있어요. 측정한 곳에서 어떤 기준이 적용됐는지 확인해 주세요.';
    case 'check': return '대화만으로 측정값을 바꾸지 않아요. 위의 결과지 입력에서 측정일과 수치, 단위를 원본과 대조하고 확인해 주세요.';
    case 'restriction': return '말씀하신 내용은 운동 허가로 처리하지 않아요. 운동 목표와 여건은 계속 정리할 수 있어요.';
    case 'safety': return '운동 가능 여부와 구체적인 운동량은 여기서 정하지 않아요. 현재 증상이나 제한이 있다면 담당 의료진에게 가능한 활동 범위와 주의할 점을 먼저 확인하세요.';
    case 'overview': return values.length ? values.map(row => ({
      fatMass:mass, fatPercent:ratio, skeletalMuscle:muscle, weight, height:label('height')+'는 측정에 사용한 신장이에요.',
    })[row.metric]).join('\n') : '확인한 결과지가 없어요. 결과지를 입력하거나 체지방량, 체지방률, 골격근량처럼 궁금한 항목을 물어보세요.';
    case 'finish': return '여기서 상담을 마칠게요. 아래에서 대화를 다시 이어갈 수도 있어요.';
    case 'exercise': return '운동 목표와 여건을 정리해 볼게요. 체성분만으로 운동 강도나 중량을 정하지 않아요.';
    case 'unknown': return '어떤 항목이 궁금한지 조금 더 알려 주세요. 체지방량과 체지방률의 차이, 골격근량의 의미, 이전 검사와 비교할 때 확인할 점을 설명할 수 있어요.';
  }
}
