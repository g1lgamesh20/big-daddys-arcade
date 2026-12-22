/* Read-only DON readiness panel. No notifications or recovery actions are triggered. */
const time=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'not recorded';
const age=(v,now)=>v&&Number.isFinite(Date.parse(v))?(Date.parse(v)>now+300000?Infinity:Math.max(0,(now-Date.parse(v))/60000)):Infinity;
const easternDate=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
export function summarizeReadiness({health,daily,weekly,monthly,monthlyControl,holidayLedger,thursdayPush,fridayPush,ledger,server},now=Date.now()){
 const rows=[];const add=(level,title,detail)=>rows.push({level,title,detail});
 const gap=age(health?.last_success_at,now),scheduled=age(health?.last_scheduled_success_at,now);
 const automatic=age(health?.last_automatic_success_at||health?.last_scheduled_success_at,now);
 add(!health?'unknown':gap>35?'warning':'ok','Score refresh',health?'Last success '+time(health.last_success_at)+' • target 30 min • '+(Number.isFinite(gap)?Math.round(gap)+' min old':'timestamp missing or invalid')+' • previous successful gap '+(health.previous_success_gap_minutes??'unknown')+' min':'Refresh health unavailable');
 if(health&&scheduled>65)add('warning','Scheduled score refresh','Last scheduled success '+time(health.last_scheduled_success_at)+'. Last backstop '+time(health.last_backstop_success_at)+'. Check GitHub Actions.');
 if(health)add(automatic>65?'warning':'info','Automatic recovery','Last automatic success '+time(health.last_automatic_success_at||health.last_scheduled_success_at)+' • backstop '+time(health.last_backstop_success_at)+'. Successful runs only; not proof of all scheduled dispatches.');
 const today=easternDate(now),day=daily?.days?.find(x=>x.date===today);
 add(day?'ok':'warning','Daily challenge',day?day.game+' • '+today:'No current Eastern-date selection found.');
 add(weekly?'info':'unknown','Thursday challenge',weekly?String(weekly.game||'No game')+' • '+String(weekly.thursday_date||weekly.week||'')+' • '+String(weekly.status||'unknown'):'Weekly state unavailable.');
 add(monthlyControl?.enabled===false?'info':!monthly?'unknown':monthly.month!==today.slice(0,7)||monthly.status==='provisional'?'warning':'ok','Monthly challenge',monthlyControl?.enabled===false?'Paused by operator; no monthly event expected.':monthly?String(monthly.game||'No game')+' • '+monthly.month+' • '+monthly.status+' • '+String(monthly.approval_status||'approval status unknown'):'Monthly state unavailable.');
 const localHour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'}).format(new Date(now)));
 const date=new Date(today+'T00:00:00Z'),weekday=date.getUTCDay(),week=new Date(date);
 week.setUTCDate(date.getUTCDate()-(weekday+3)%7);
 const weekKey=week.toISOString().slice(0,10);
 for(const [title,state,due] of [['Thursday announcement',thursdayPush,weekday!==4||localHour>=9],['Friday champion announcement',fridayPush,weekday!==4&&(weekday!==5||localHour>=9)]]){
  const weeks=Array.isArray(state?.announced_weeks)?state.announced_weeks:null, recorded=weeks?.includes(weekKey);
  add(!weeks?'unknown':recorded?'ok':due?'warning':'info',title,recorded?'Recorded for '+weekKey+' • not proof of device delivery.':!weeks?'Announcement state unavailable.':due?'No record for '+weekKey+' • check whether the event/result is eligible to announce.':'Not due yet for '+weekKey);
 }
 const holidayRecords=holidayLedger?.schema_version===1&&holidayLedger.accepted&&typeof holidayLedger.accepted==='object'&&!Array.isArray(holidayLedger.accepted)?Object.values(holidayLedger.accepted):null;
 const latest=holidayRecords?.filter(x=>x&&typeof x.kind==='string'&&Number.isFinite(Date.parse(x.accepted_at))).sort((a,b)=>Date.parse(b.accepted_at)-Date.parse(a.accepted_at))[0];
 add(!holidayRecords?'unknown':'info','Holiday and birthday announcements',!holidayRecords?'Acceptance ledger unavailable.':latest?'Latest provider acceptance '+time(latest.accepted_at)+' • '+latest.date+' • not proof of device delivery.':'No provider acceptance recorded since monitoring began.');
 const yesterday=new Date(date);yesterday.setUTCDate(date.getUTCDate()-1);
 for(const [md,kind,title] of [['12-24','christmas','Christmas announcement'],['12-31','new_year','New Year announcement']]){
  const dateKey=today.endsWith(md)?today:yesterday.toISOString().slice(0,10).endsWith(md)?yesterday.toISOString().slice(0,10):null;
  if(!dateKey)continue;
  const confirmed=holidayRecords?.find(x=>x?.kind===kind&&x.date===dateKey&&Number.isFinite(Date.parse(x.accepted_at)));
  add(!holidayRecords?'unknown':confirmed?'ok':dateKey!==today||localHour>=9?'warning':'info',title,confirmed?'Provider accepted '+time(confirmed.accepted_at)+' • not proof of device delivery.':!holidayRecords?'Acceptance ledger unavailable.':dateKey!==today||localHour>=9?'No provider acceptance recorded for '+dateKey:'Scheduled for 9 AM Eastern.');
 }
 const awards=Array.isArray(ledger?.awards)?ledger.awards:null;
 const ids=awards?.map(x=>x?.id)||[],invalid=ids.filter(x=>typeof x!=='string'||!x).length,duplicates=ids.length-new Set(ids).size;
 add(!awards?'unknown':invalid||duplicates?'warning':'ok','Verified achievement ledger',awards?ids.length+' records • '+duplicates+' duplicate IDs • '+invalid+' missing IDs':'Ledger unavailable.');
 if(!server){add('unknown','Private operator checks','Unavailable. Verify DON GitHub operator access and retry.');return rows;}
 const w=server.score_watchdog;
 if(!w){add('unknown','Independent score watchdog','Monitoring status unavailable.');}
 else{
  const sampled=age(w.last_checked_at,now),beat=age(w.heartbeat_at,now);
  const healthy=w.status==='fresh'&&sampled<=15&&beat<=35;
  const reason=sampled>15?'Monitor sample overdue or missing':w.status==='fresh'&&beat>35?'Score heartbeat now stale':({fresh:'Score heartbeat fresh',stale:'Score heartbeat stale',fetch_error:'Heartbeat request failed',invalid_heartbeat:'Invalid heartbeat',regressed_heartbeat:'Heartbeat moved backward',not_checked:'Waiting for first check'})[w.status]||'Unknown monitor status';
  add(healthy?'ok':'warning','Independent score watchdog',reason+' • last checked '+time(w.last_checked_at)+' • score refreshed '+time(w.heartbeat_at)+(w.pending?' • check pending':'')+' • '+(w.recovery_enabled?'Automatic recovery enabled':'Monitor only; automatic recovery not enabled'));
 }
 if(w){
  const rs=w.recovery_status;
  const outcome=({disabled:'Disabled',queued:'Request queued',claimed:'Request in progress',verified_read:'Personal token read access verified; write not yet tested',verified_app:'GitHub App minted scoped token; workflow access verified',app_config_incomplete:'GitHub App setup is incomplete',app_auth_error:'GitHub App could not mint a valid scoped token',credential_missing:'GitHub credential missing',auth_error:'GitHub authorization failed',api_error:'GitHub request failed',network_error:'Network failure',skipped_fresh:'Skipped; score already refreshed',invalid_heartbeat:'Invalid or inaccessible heartbeat; did not dispatch',accepted:'GitHub accepted backup request; score refresh not yet confirmed',accepted_app:'GitHub App accepted backup request; score refresh not yet confirmed',accepted_pat_fallback:'App credential failed; personal token fallback accepted backup request',unconfirmed:'Request outcome unconfirmed',cancelled:'Cancelled by freshness or safety gate'})[rs]||'Not yet configured';
  const warning=['credential_missing','auth_error','api_error','network_error','invalid_heartbeat','unconfirmed','app_config_incomplete','app_auth_error','accepted_pat_fallback'].includes(rs);
  add(warning?'warning':w.recovery_enabled&&['accepted','accepted_app','verified_app'].includes(rs)?'ok':'info','Automatic score recovery',(w.recovery_enabled?'Enabled':'Disabled')+' • '+outcome+' • last backup request '+time(w.recovery_last_attempt_at)+' • last accepted '+time(w.recovery_last_accepted_at)+(Number.isInteger(w.recovery_last_http_status)?' • HTTP '+w.recovery_last_http_status:'')+(w.recovery_last_app_verified_at?' • App verified '+time(w.recovery_last_app_verified_at):'')+(w.recovery_last_app_accepted_at?' • Last App recovery accepted '+time(w.recovery_last_app_accepted_at):'')+(w.recovery_last_pat_fallback_at?' • Last personal token fallback '+time(w.recovery_last_pat_fallback_at):''));
 }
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
 const paths={health:'refresh-health.json',daily:'daily-champion.json',weekly:'thursday-challenge.json',monthly:'monthly-challenge-live.json',monthlyControl:'monthly-challenge-control.json',holidayLedger:'holiday-notification-state.json',thursdayPush:'thursday-notification-state.json',fridayPush:'friday-champion-notification-state.json',ledger:'verified-challenge-awards.json'};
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