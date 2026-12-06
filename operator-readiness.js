/* Read-only DON readiness panel. No notifications or recovery actions are triggered. */
const time=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'not recorded';
const age=(v,now)=>v&&Number.isFinite(Date.parse(v))?Math.max(0,(now-Date.parse(v))/60000):Infinity;
const easternDate=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
export function summarizeReadiness({health,daily,weekly,monthly,ledger,server},now=Date.now()){
 const rows=[];const add=(level,title,detail)=>rows.push({level,title,detail});
 const gap=age(health?.last_success_at,now),scheduled=age(health?.last_scheduled_success_at,now);
 add(!health?'unknown':gap>90?'warning':'ok','Score refresh',health?'Last success '+time(health.last_success_at)+' • scheduled '+time(health.last_scheduled_success_at)+' • backstop '+time(health.last_backstop_success_at)+(scheduled>90?' • scheduled refresh overdue':''):'Refresh health unavailable');
 if(health&&scheduled>90)add('warning','Scheduled score refresh','Last scheduled success '+time(health.last_scheduled_success_at)+'. Check GitHub Actions. Last automatic recovery: '+time(health.last_backstop_success_at)+'. Use existing manual refresh if necessary.');
 const today=easternDate(now),day=daily?.days?.find(x=>x.date===today);
 add(day?'ok':'warning','Daily challenge',day?day.game+' • '+today:'No current Eastern-date selection found.');
 add(weekly?'info':'unknown','Thursday challenge',weekly?String(weekly.game||'No game')+' • '+String(weekly.thursday_date||weekly.week||'')+' • '+String(weekly.status||'unknown'):'Weekly state unavailable.');
 add(!monthly?'unknown':monthly.month!==today.slice(0,7)||monthly.status==='provisional'?'warning':'ok','Monthly challenge',monthly?String(monthly.game||'No game')+' • '+monthly.month+' • '+monthly.status+' • '+String(monthly.approval_status||'approval status unknown'):'Monthly state unavailable.');
 const awards=Array.isArray(ledger?.awards)?ledger.awards:null;
 const ids=awards?.map(x=>x?.id)||[],invalid=ids.filter(x=>typeof x!=='string'||!x).length,duplicates=ids.length-new Set(ids).size;
 add(!awards?'unknown':invalid||duplicates?'warning':'ok','Verified achievement ledger',awards?ids.length+' records • '+duplicates+' duplicate IDs • '+invalid+' missing IDs':'Ledger unavailable.');
 if(!server){add('unknown','Private operator checks','Unavailable. Verify DON GitHub operator access and retry.');return rows;}
 for(const j of server.jobs||[]){
  const cutoff=j.jobname.includes('every-minute')?5:26*60;
  add(j.active&&j.status==='succeeded'&&age(j.start_time,now)<=cutoff?'ok':'warning','Job: '+j.jobname,(j.active?'Enabled':'Disabled')+' • '+(j.status||'no run')+' • '+time(j.start_time)+' • dispatch only, not delivery proof');
 }
 if(!server.jobs?.length)add('warning','Scheduled jobs','No monitored jobs returned.');
 for(const d of server.duels||[]){
  const review=d.status==='awaiting_scores'||(d.status==='pending'?Date.parse(d.response_deadline)<=now:Date.parse(d.score_deadline)<=now);
  const stale=d.status==='accepted'&&age(d.live_scores_checked_at,now)>5;
  add(review||stale?'warning':'info','Duel: '+d.challenger_name+' vs '+(d.opponent_name||'?'),d.game_name+' • '+d.status+' • '+(review?'Operator review needed':stale?'Verified score check stale or missing':'Deadline '+time(d.status==='pending'?d.response_deadline:d.score_deadline))+' • verified submissions '+(d.challenger_locked_in?'LOCKED IN':'WAITING')+' / '+(d.opponent_locked_in?'LOCKED IN':'WAITING'));
 }
 if(!server.duels?.length)add('ok','Open Duels','None awaiting response or scores.');
 const p=server.personal_push||{},inv=server.invite_delivery||{};
 add('info','Private push subscriptions',String(server.active_subscriptions??'unknown')+' active device subscriptions; not a count of players.');
 add((p.failed||p.pending||p.reserved)?'warning':'info','Personal push outbox',Object.entries(p).map(([k,v])=>k+': '+v).join(' • ')||'No entries. Provider acceptance is not phone delivery.');
 add(inv.claimed_unconfirmed||inv.unclaimed?'warning':'info','Private Duel invitations',(inv.recorded??0)+' recorded • '+(inv.claimed_unconfirmed??0)+' claimed without confirmation • '+(inv.unclaimed??0)+' unclaimed. Check OneSignal; do not blindly resend.');
 return rows;
}
export function mountOperatorReadiness({host,supabase}){
 const doc=host.ownerDocument, panel=doc.createElement('details');panel.style.cssText='margin:12px 0;padding:12px;border:1px solid #6deeff;border-radius:10px;background:#140d25;color:#fff';
 const summary=doc.createElement('summary');summary.textContent='🩺 OPERATOR READINESS CHECK';summary.style.cssText='cursor:pointer;color:#8cff7b;font-weight:800';
 const button=doc.createElement('button');button.type='button';button.textContent='↻ RUN READ-ONLY CHECK';
 const status=doc.createElement('p');status.setAttribute('role','status');status.textContent='Open and run check. No pushes or data changes.';
 const list=doc.createElement('div');panel.append(summary,button,status,list);host.append(panel);
 const paths={health:'refresh-health.json',daily:'daily-champion.json',weekly:'thursday-challenge.json',monthly:'monthly-challenge-live.json',ledger:'verified-challenge-awards.json'};
 async function read(path){try{const r=await fetch('./'+path,{cache:'no-store'});return r.ok?await r.json():null;}catch{return null;}}
 button.addEventListener('click',async()=>{
  if(button.disabled||!host.isConnected)return;button.disabled=true;list.replaceChildren();status.textContent='Checking…';
  try{
   const {data:server,error}=await supabase.rpc('arcade_operator_readiness');
   if(error||!server){status.textContent='Verified DON operator access required or service unavailable.';return;}
   const data=Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([k,v])=>[k,await read(v)])));
   if(!panel.isConnected)return;
   for(const row of summarizeReadiness({...data,server})){
    const item=doc.createElement('div');item.style.cssText='margin:8px 0;padding:8px;border-bottom:1px solid #50376c;overflow-wrap:anywhere';
    const title=doc.createElement('strong');title.style.color=row.level==='ok'?'#8cff7b':row.level==='warning'?'#ffcf69':'#9deaff';title.textContent=({ok:'✓',warning:'⚠',info:'•',unknown:'?'})[row.level]+' '+row.title;
    const detail=doc.createElement('div');detail.style.fontSize='12px';detail.textContent=row.detail;item.append(title,detail);list.append(item);
   }
   status.textContent='Checked '+time(server.checked_at)+'. Existing recovery shortcuts remain in this room; nothing was sent or changed.';
  }catch{status.textContent='Check failed; retry when connected.';}finally{button.disabled=false;}
 });
 return panel;
}