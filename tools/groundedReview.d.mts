import type {Review} from './retrieval.mjs';

export function groundedReview(lib:unknown, query:string, context:string[], today?:string, age?:number|null):
  Review & {expanded:boolean; original:string[]};
export function reviewMemo(lib:unknown, query:string, context:string[], today?:string, age?:number|null):Review;
