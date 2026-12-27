import type { PreviousFacts } from './resume';
export const topics = [
  'purpose','priority','currentDiscomfort','restriction','barrier','support',
  'availability','place','minutes','preference','equipment','activity','experience',
] as const;
export type Topic = typeof topics[number];
export const modelReasons = {
  barrier:'repeatStop', support:'unfamiliar', availability:'scheduleBarrier',
  preference:'knownSetting', place:'missingSetting', minutes:'missingSetting',
  equipment:'missingSetting', activity:'missingHistory', experience:'missingHistory',
} as const;
export type ModelTopic = keyof typeof modelReasons;
export const quoteFields = ['barrier','availability','minutes','place','activity','experience','preference','equipment'] as const;
export type QuoteField = typeof quoteFields[number];
export type Field = QuoteField|'request'|'goal';
export type Token = {visitId:string; epoch:number; draftRevision:number; sessionId:string; revision:number; requestSeq:number};
export type Turn = {
  id:number; kind:'opening'|'answer'|'note'|'correction'; asked:Topic|null; text:string;
  quick?:boolean; containsAlias?:boolean; actualQuestion?:string; correction?:{targetTurnId:number; field:Field|'whole'};
};
export type Candidate = {
  field:Field; turnId:number; quote:string; start:number; end:number;
  source:'rule'|'model'|'choice'|'manual'; state:'proposed'|'conflict'|'superseded';
};
export type Next =
  | {kind:'ask';topic:Topic; why:string; model?:boolean}
  | {kind:'review'|'clarify'|'hold'|'handoff'; why:string; ready?:boolean};
export type Disposition = 'deferred'|'unknown'|'refused';
export type Proposal = {
  quotes:{field:QuoteField;quote:string}[];
  questionId: ModelTopic|null; reasonCode:typeof modelReasons[ModelTopic]|'abstain';
};
export type InterviewSession = {
  previous?:PreviousFacts;
  token:Token; turns:Turn[]; candidates:Candidate[];
  known:Partial<Record<Topic,string>>; skipped:Partial<Record<Topic,Disposition>>;
  shown:Topic[]; askedCount:number; stopped:boolean; handoff:boolean;
  extended?:boolean;
  safety:boolean; hold:boolean; privateNote:boolean; clarify:boolean;
  purpose:'unknown'|'practice'|'explanation'|'facility';
  next:Next;
};
