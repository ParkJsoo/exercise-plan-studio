export type Review = {
  message:string; status:string; review_through?:string;
  snapshot?:{registry:string;registry_sha256:string;claims_sha256:string};
  hits:Array<{id:string;source_id:string;sentence:string;version:string;location:string;
    population:string;exclusion:string;url:string;title:string}>;
  conflict?:{locations:string[];version:string;url:string};
};
export function reviewQuestion(lib:unknown,query:string,context:string[],today?:string,age?:number|null):Review;
export function seoulDay():string;
