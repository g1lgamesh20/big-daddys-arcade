// Pure, deterministic social milestone evaluator shared by the deployed Edge
// Function and the offline regression suite. Only server-audited events enter it.
export const THRESHOLDS=[1,5,10,25,50,100];
export const DAILY_CAP=3;
export const MOMENT_CAP=5;
export const MOMENT_THRESHOLDS=[1,5,15,30,60];
const momentNames=['For the Record','Remember When?','The Storyteller','Keeper of the Lore','Man Cave Historian'];
export const REACTIONS=new Set(['heart','invader','joystick','gamepad','quarter','trophy','poop','angry']);
export const MOMENT_REACTIONS=new Set(['laugh','poop','angry','puke','sad','heart','wow','thumbsup']);
const talkNames=['Trash Talk Rookie','Trash Talk Regular','Trash Talk Veteran','Trash Talk Legend','Master of Banter','Arcade Mouthpiece'];
const propsNames=['Props Giver','Hi 5!','Good Sport','Hype Squad','Community Champion','Props Legend'];
export const validPlayer=s=>typeof s==='string'&&/^[A-Z0-9 ]{1,3}$/.test(s)&&!!s.trim();
const dateFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const eastDay=timestamp=>dateFmt.format(new Date(timestamp));
export function evaluateSocialActivity(events,scorer,now=new Date()){
 if(!Array.isArray(events)||!(scorer instanceof Map)||!Number.isFinite(+now))throw Error('Invalid social evidence');
 const groups=new Map(),machine=new Map(),seen=new Set(),momentTimes=new Map();
 const daySet=(map,key,day)=>{
  if(!map.has(key))map.set(key,new Map());
  const days=map.get(key);
  if(!days.has(day))days.set(day,new Set());
  return days.get(day);
 };
 for(const e of events){
  if(!validPlayer(e?.player_initials)||!['trash_talk','give_props','moment_post'].includes(e?.kind))continue;
  if(e.source_id==null||!['reaction','score_comment','community_comment','moment_post','thread_comment','thread_reaction'].includes(e.source_type))continue;
  const time=Date.parse(e.occurred_at);
  if(!Number.isFinite(time)||time>+now)continue;
  const player=e.player_initials.trim(),day=eastDay(time),evidence=e.source_type+':'+(e.source_type.startsWith('thread_')||e.source_type==='moment_post'?player+':':'')+String(e.source_id);
  if(seen.has(evidence))continue;
  let creditKey=evidence;
  if(e.kind==='give_props'){
   if(!REACTIONS.has(e.reaction)&&!(e.source_type==='thread_reaction'&&/^moment(?:_photo)?:/.test(e.target_key||'')&&MOMENT_REACTIONS.has(e.reaction)))continue;
   if(e.source_type==='thread_reaction'){
    if(typeof e.target_key!=='string'||!e.target_key||!validPlayer(e.recipient)||e.recipient.trim()===player)continue;
    creditKey='thread:'+e.target_key;
    // The original hidden score-recipient achievement retains its exact definition.
   }else{
    if(e.source_type!=='reaction'||e.score_id==null)continue;
    const score=String(e.score_id),rawRecipient=scorer.get(score);
    if(!validPlayer(rawRecipient)||rawRecipient.trim()===player)continue;
    creditKey=score;daySet(machine,player,day).add(rawRecipient.trim());
   }
  }else if(e.kind==='moment_post'){
   if(e.source_type!=='moment_post')continue;
   const moments=momentTimes.get(player)||[];moments.push({day,time});momentTimes.set(player,moments);
  }else if(!['score_comment','community_comment','thread_comment'].includes(e.source_type))continue;
  seen.add(evidence);
  daySet(groups,e.kind+':'+player,day).add(creditKey);
 }
 const awards=[],progress=Object.create(null);
 for(const [key,days] of groups){
  const split=key.indexOf(':'),kind=key.slice(0,split),player=key.slice(split+1);
  // Repeat each Eastern date up to three times; the threshold's actual date
  // is the date of the nth credited action, not the nth distinct day.
  const dates=[...days.entries()].sort(([a],[b])=>a.localeCompare(b))
   .flatMap(([day,credits])=>Array(Math.min(kind==='moment_post'?MOMENT_CAP:DAILY_CAP,credits.size)).fill(day));
  const metric=kind==='moment_post'?'moments_submission':'social_'+kind;
  const creditedTimes=[];if(kind==='moment_post'){const counts=new Map();for(const item of (momentTimes.get(player)||[]).sort((a,b)=>a.time-b.time)){const count=counts.get(item.day)||0;if(count<MOMENT_CAP){creditedTimes.push(item.time);counts.set(item.day,count+1);}}}
  (progress[player]??={social_trash_talk:0,social_give_props:0})[metric]=dates.length;
  (kind==='moment_post'?MOMENT_THRESHOLDS:THRESHOLDS).forEach((threshold,index)=>{
   if(dates.length<threshold)return;
   const type=metric;
   awards.push({id:type+':'+player+':'+threshold,type,name:(kind==='moment_post'?momentNames:kind==='trash_talk'?talkNames:propsNames)[index],player,date:dates[threshold-1],
    milestone:threshold,...(kind==='moment_post'?{verified_at:new Date(creditedTimes[threshold-1]).toISOString()}:{}),verification_method:kind==='moment_post'?'server_verified_player_pass_moments':'server_recorded_social_activity_user_supplied_initials'});
  });
 }
 // The secret's requirement remains three DIFFERENT score recipients on one
 // Eastern day, with every supported reaction now eligible.
 for(const [player,days] of machine){
  const dates=[...days.entries()].filter(([,recipients])=>recipients.size>=3).map(([day])=>day).sort();
  if(dates.length)awards.push({id:'secret_props_machine:'+player,type:'secret_props_machine',name:'PROPS MACHINE!',player,date:dates[0],
   verification_method:'server_recorded_three_distinct_score_recipients_user_supplied_initials'});
 }
 return {awards:awards.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)),progress};
}

// Preserve the original award-only evaluator contract.
export function evaluateSocialAwards(events,scorer,now=new Date()){return evaluateSocialActivity(events,scorer,now).awards;}
