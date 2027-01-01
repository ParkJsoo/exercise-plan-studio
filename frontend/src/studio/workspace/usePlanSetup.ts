import { useState } from 'react';
import { seoulDate } from '../dates';
import type { Member, Plan } from '../plan/types';
import type { SavedWorkspace } from '../storage';

type Fields = Pick<SavedWorkspace['setup'], 'mode' | 'source' | 'startDate' | 'weeks'>;

export function draftRequirements(member: Member, showRequirements: boolean) {
  const required = [
    {name:'나이',label:'나이(만 18~120세)',selector:'.intake-basics input',
      missing:member.age==null || !Number.isInteger(member.age) || member.age<18 || member.age>120},
    {name:'주당 횟수',label:'주당 가능 횟수(1~7회)',selector:'.intake-availability input',
      missing:!Number.isInteger(member.daysPerWeek) || !member.daysPerWeek || member.daysPerWeek<1 || member.daysPerWeek>7},
    {name:'회당 시간',label:member.minutes && member.minutes>240?'회당 가능 시간(240분 이내)':'회당 가능 시간',selector:'.intake-availability .quick-number:last-child input',
      missing:!member.minutes || member.minutes<=0 || member.minutes>240},
  ].filter(field=>field.missing);
  const underage=member.age!=null && member.age<18;
  const draftError = showRequirements && required.length
    ? underage ? '자동 초안은 만 18세 이상만 지원합니다. 계획 준비에서 다른 작성 방법을 열어 회차별 기록 입력을 선택하세요.'
      : '초안을 만들려면 입력하세요 · '+required.map(field=>field.label).join(', ') : undefined;
  return {required, underage, draftError};
}

// Editable fields have a shorter lifetime than the workspace's origin and
// sharing scope. Restoring an edition replaces all four fields together.
export function usePlanSetup(member: Member, importing: boolean, plan?: Plan) {
  const [fields, setFields] = useState<Fields>(() => ({
    mode: importing ? 'import' : 'new',
    source: '',
    startDate: plan?.startDate ?? seoulDate(),
    weeks: plan?.weeks ?? 4,
  }));
  const [choicePending, setChoicePending] = useState(false);
  const [bodyDraftDirty, setBodyDraftDirty] = useState(false);
  const [showRequirements, setShowRequirements] = useState(false);

  function update(patch: Partial<Fields>) {
    setFields(previous => ({...previous, ...patch}));
  }

  function restore({mode, source, startDate, weeks}: Fields) {
    setFields({mode, source, startDate, weeks});
    setBodyDraftDirty(false);
    setShowRequirements(false);
  }

  return {
    fields, update, restore, choicePending, setChoicePending, bodyDraftDirty, setBodyDraftDirty,
    setShowRequirements, requirements: draftRequirements(member, showRequirements),
  };
}
