import assert from 'node:assert/strict';
import {evaluateSocialAwards,evaluateSocialActivity,DAILY_CAP,REACTIONS} from '../supabase/functions/arcade-social-awards/rules.mjs';
const now=new Date('2026-12-28T22:00:00Z'),a='2026-12-27T04:59:59Z',b='2026-12-27T05:00:00Z';
const score=new Map([['1','RDG'],['2','SPC'],['3','VJG'],['4','RDG'],['5','DON'],['6','RDG'],['7','SPC'],['8','VJG']]);
const props=(id,score_id,reaction,occurred_at=a,player_initials='DON')=>({source_type:'reaction',source_id:id,kind:'give_props',player_initials,score_id,reaction,occurred_at});
const talk=(id,occurred_at=a,source_type='score_comment')=>({source_type,source_id:id,kind:'trash_talk',player_initials:'DON',occurred_at});
assert.equal(DAILY_CAP,3);assert.equal(REACTIONS.size,8);
for(const reaction of REACTIONS)assert(evaluateSocialAwards([props(1,1,reaction)],score,now).some(x=>x.id==='social_give_props:DON:1'),reaction);
const first=[props(1,1,'angry'),props(2,2,'poop'),props(3,3,'heart'),props(4,4,'quarter'),props(5,5,'heart'),props(6,999,'poop'),props(7,1,'joystick'),props(8,2,null),props(9,1,'bogus')];
const firstTalk=[talk(1),talk(2),talk(3,a,'community_comment'),talk(4),talk(4)];
const day1=evaluateSocialAwards([...first,...firstTalk],score,now);
assert.deepEqual(day1.map(x=>x.id),['secret_props_machine:DON','social_give_props:DON:1','social_trash_talk:DON:1']);
const day2=evaluateSocialAwards([...first,...firstTalk,props(10,6,'poop',b),talk(5,b)],score,now);
assert(!day2.some(x=>x.milestone===5),'Cap of 3 from day 1 plus 1 on day 2 must total 4.');
const all=[...first,...firstTalk,props(10,6,'poop',b),props(11,7,'angry',b),talk(5,b),talk(6,b,'community_comment')];
const due=evaluateSocialAwards(all,score,now);
assert.deepEqual({...evaluateSocialActivity([...first,...firstTalk,props(10,6,'poop',b),talk(5,b)],score,now).progress.DON},{social_trash_talk:4,social_give_props:4});
assert.deepEqual({...evaluateSocialActivity([...all,...all],score,now).progress.DON},{social_trash_talk:5,social_give_props:5});
assert.deepEqual(due.filter(x=>x.milestone===5).map(x=>[x.id,x.date]),[['social_give_props:DON:5','2026-12-27'],['social_trash_talk:DON:5','2026-12-27']]);
assert.deepEqual(evaluateSocialAwards([...all,...all],score,now),due,'Duplicate source events must not increase progress');
assert(!evaluateSocialAwards([props(1,5,'angry'),props(2,999,'heart'),props(3,1,'quarter','2027-01-01T05:00:00Z'),props(4,1,null)],score,now).length);
const switchRows=[props(1,1,'heart'),props(2,1,'angry'),props(3,1,'poop'),props(4,1,'heart'),props(5,2,'angry',b),props(6,3,'poop',b)];
assert(!evaluateSocialAwards(switchRows,score,now).some(x=>x.milestone===5),'Reaction changes for the same score get one daily credit');
assert(!evaluateSocialAwards([props(1,1,'heart'),props(2,4,'poop'),props(3,6,'angry')],score,now).some(x=>x.type==='secret_props_machine'),'Secret still requires three recipients');
assert(evaluateSocialAwards([props(1,1,'angry'),props(2,2,'poop'),props(3,3,'heart')],score,now).some(x=>x.type==='secret_props_machine'));
const dst='2026-11-01T05:30:00Z',dst2='2026-11-01T06:30:00Z';
assert(!evaluateSocialAwards([props(1,1,'poop',dst),props(2,2,'poop',dst),props(3,3,'poop',dst),props(4,4,'poop',dst2),props(5,6,'poop',dst2)],score,now).some(x=>x.milestone===5));
const moment=(i,occurred_at=a)=>({source_type:'moment_post',source_id:'distinct-'+i,kind:'moment_post',player_initials:'DON',occurred_at});
const mems=[...Array.from({length:6},(_,i)=>moment(i)),moment(7,b),moment(0)];
const momentsResult=evaluateSocialActivity(mems,score,now);
assert.equal(momentsResult.progress.DON.moments_submission,6);
assert.deepEqual(momentsResult.awards.map(x=>x.id),['moments_submission:DON:1','moments_submission:DON:5']);
assert.equal(momentsResult.awards[0].verified_at,new Date(a).toISOString());
const threadProps=(i,occurred_at=a)=>({source_type:'thread_reaction',source_id:'react-'+i,kind:'give_props',player_initials:'DON',target_key:'news:'+i,recipient:'SPC',reaction:'poop',occurred_at});
const threadTalk=(i,occurred_at=a)=>({...talk(i,occurred_at,'thread_comment'),target_key:'news:1'});
const joined=evaluateSocialActivity([props(1,1,'heart'),props(2,2,'angry'),threadProps(1),threadProps(2),talk(1),talk(2),threadTalk(1),threadTalk(2),threadProps(3,b),threadTalk(3,b)],score,now);
assert.equal(joined.progress.DON.social_give_props,4);
assert.equal(joined.progress.DON.social_trash_talk,4);
const photoProps=(reaction,target='moment_photo:foo:0',source_type='thread_reaction')=>({...threadProps(reaction),reaction,target_key:target,source_type});
for(const reaction of ['laugh','poop','angry','puke','sad','heart','wow','thumbsup'])assert(evaluateSocialAwards([photoProps(reaction)],score,now).some(x=>x.id==='social_give_props:DON:1'),reaction);
assert(!evaluateSocialAwards([photoProps('laugh','news:foo')],score,now).length);
const photoCap=evaluateSocialActivity([props(1,1,'heart'),photoProps('laugh'),photoProps('puke','moment:foo'),photoProps('sad','moment_photo:foo:1')],score,now);
assert.equal(photoCap.progress.DON.social_give_props,3,'Photo and whole post reactions share the existing daily cap');
assert.equal(evaluateSocialActivity([photoProps('laugh'),photoProps('sad')],score,now).progress.DON.social_give_props,1,'Changing an emoji on one photo is one daily credit');
// Memories and their individual photos also count as ordinary comments, with the same
// three-per-Eastern-day allowance as existing score and community conversations.
const momentTalk=(id,target_key,occurred_at=a)=>({...threadTalk(id,occurred_at),target_key});
const memoryComments=[talk(1),momentTalk(2,'moment:foo'),momentTalk(3,'moment_photo:foo:0'),momentTalk(4,'moment_photo:foo:1'),momentTalk(5,'moment:foo',b),momentTalk(6,'moment_photo:foo:0',b)];
const commentCredit=evaluateSocialActivity([...memoryComments,...memoryComments],score,now);
assert.equal(commentCredit.progress.DON.social_trash_talk,5);
assert(commentCredit.awards.some(x=>x.id==='social_trash_talk:DON:5'));
assert(!commentCredit.awards.some(x=>x.type.startsWith('moments_')),'Engagement uses the shared trophies, not new Moment-specific milestones');
assert.equal(evaluateSocialActivity([photoProps('laugh'),photoProps('puke','moment:foo'),photoProps('sad','moment_photo:foo:1'),photoProps('angry','moment_photo:foo:2')],score,now).progress.DON.social_give_props,3);
// Test the actual deployed handler with mock dependencies; no network or DB writes.
let handler;globalThis.Deno={serve:fn=>handler=fn,env:{get:k=>k==='SUPABASE_URL'?'https://fixture.invalid':'mock-service-key'}};
const audited=all.map((row,i)=>({...row,id:i+1}));let requests=0;
const originalFetch=globalThis.fetch;let metricRequests=0,failMetrics=false;
globalThis.fetch=async url=>{
 if(url.endsWith('/rpc/arcade_trophy_progress_metrics')){metricRequests++;return failMetrics?new Response(null,{status:503}):Response.json([{player:'DON',duel_wins:3,trivia_correct:4}]);}
 if(url.includes('/rpc/arcade_moments_award_evidence?'))return Response.json([]);
 if(url.startsWith('https://fixture.invalid/')){
  requests++;const after=Number(new URL(url).searchParams.get('id').split('.')[1]);
  return Response.json(audited.filter(e=>e.id>after).slice(0,4));
 }
 assert(url.includes('iScored.info'));return Response.json({scores:[...score].map(([id,name])=>({id,name}))});
};
try{
 await import('../supabase/functions/arcade-social-awards/index.ts');
 const response=await handler(new Request('https://fixture.invalid/functions/v1/arcade-social-awards'));
 assert.equal(response.status,200);const payload=await response.json();
 assert.equal(payload.prospective_only,true);assert.deepEqual(payload.awards,due);assert.equal(payload.award_count,due.length);
 assert(requests>2,'Must continue through every page, even when API returns small pages');
 assert.equal(payload.progress.DON.social_trash_talk,5);
 assert.equal(payload.progress.DON.social_give_props,5);
 assert.equal(metricRequests,0,'Award-only callers must not query supplemental metrics');
 const withMetrics=await handler(new Request('https://fixture.invalid/functions/v1/arcade-social-awards?progress=1'));
 const expanded=await withMetrics.json();assert.equal(expanded.competitive_progress[0].duel_wins,3);assert.equal(metricRequests,1);
 failMetrics=true;
 const degraded=await handler(new Request('https://fixture.invalid/functions/v1/arcade-social-awards?progress=1'));
 assert.equal(degraded.status,200);const degradedData=await degraded.json();assert.equal(degradedData.competitive_progress,null);assert.deepEqual(degradedData.awards,due);
 assert.equal((await handler(new Request('https://fixture.invalid/',{method:'POST'}))).status,405);
 assert.equal((await handler(new Request('https://fixture.invalid/',{headers:{origin:'https://untrusted.example'}}))).status,403);
}finally{globalThis.fetch=originalFetch;delete globalThis.Deno;}
console.log('PASS: live social evaluator, all 8 reactions, independent caps, Eastern midnight/DST, duplicate protections, secret recipients, endpoint and pagination');

