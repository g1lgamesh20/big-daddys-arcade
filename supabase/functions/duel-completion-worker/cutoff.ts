// Pure cutoff decisions: absence from the approved feed is not proof of no-show.
export type ScoreEvidence={id:string;score:number};
export type CutoffState="played"|"awaiting-scores"|"cutoff-review-required"|"challenger_no_show"|"opponent_no_show"|"double_no_show";
export function cutoffState(a:ScoreEvidence|null,b:ScoreEvidence|null,deadline:string,now:number,queueConfirmed=false):CutoffState{
 const end=Date.parse(deadline);
 if(!Number.isFinite(end)||!Number.isFinite(now))throw Error("invalid cutoff");
 const validate=(x:ScoreEvidence|null)=>x===null||(typeof x.id==="string"&&/^\d+$/.test(x.id)&&Number.isSafeInteger(x.score)&&x.score>=0);
 if(!validate(a)||!validate(b))throw Error("invalid score evidence");
 if(a!==null&&b!==null)return "played";
 if(now<end)return "awaiting-scores";
 if(queueConfirmed!==true)return "cutoff-review-required";
 return a===null?(b===null?"double_no_show":"challenger_no_show"):"opponent_no_show";
}
export function sameEvidence(a:ScoreEvidence|null,b:unknown):boolean{
 if(a===null)return b===null;
 if(!b||typeof b!=="object")return false;
 const expected=b as Partial<ScoreEvidence>;
 return a.id===expected.id&&a.score===expected.score;
}