/* DON-only cutoff review. Server verifies GitHub session, active admin and fresh scores. */
export function mountDuelCutoffReview({host,supabase}){
 if(!host||!supabase?.functions?.invoke)return null;
 const section=document.createElement("section");
 section.id="duel-cutoff-review";
 section.style.cssText="margin:16px 0;padding:14px;border:1px solid #ff58c9;border-radius:12px;background:#170d25;color:#fff;text-align:left";
 const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
 const heading=el("h3","👻 DUEL CUTOFF REVIEW");
 heading.style.color="#ff82d8";
 const note=el("p","Only accepted Duels past their Thursday midnight cutoff appear here. Missing approved scores are not proof of a no-show. Check iScored for on-time submissions awaiting approval before confirming any result.");
 const refresh=el("button","🔄 CHECK DUELS AT CUTOFF");refresh.type="button";
 const status=el("p","Select Check Duels at Cutoff to load the review queue.");
 status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const list=document.createElement("div");
 section.append(heading,note,refresh,status,list);host.append(section);
 let generation=0,busy=false;
 const errors={
  "evidence-changed":"Scores changed while you were reviewing. Refresh the queue and recheck iScored.",
  "both-scores-now-available":"Both qualifying scores have arrived. The automatic worker will announce the played result.",
  "not-open-or-before-cutoff":"This Duel is no longer open for cutoff review.",
  "approved-feed-unavailable":"The approved iScored feed is unavailable. No result was changed.",
  "queue-review-required":"Confirm the iScored approval review first.",
  "verification-failed":"Score evidence could not be verified. No result was changed.",
 };
 async function request(body){
  const {data,error}=await supabase.functions.invoke("duel-operator-cutoff-review",{body});
  if(error){
   let result;try{result=await error.context?.json()}catch{}
   throw Error(errors[result?.reason]||"Unable to complete the review. Recheck the queue and verified DON sign-in.");
  }
  if(data?.ok!==true)throw Error(errors[data?.reason]||"No result was changed.");
  return data;
 }
 function describe(evidence){return evidence==null?"No approved qualifying score yet":Number(evidence.score).toLocaleString("en-US");}
 function render(row){
  const card=document.createElement("div");
  card.style.cssText="border:1px solid #66527b;border-radius:9px;padding:12px;margin:12px 0";
  card.append(el("strong",row.challenger_name&&row.opponent_name?row.challenger_name+" vs "+row.opponent_name+" · "+row.game_name:row.game_name||"Duel"));
  if(row.status==="verification-failed"){card.append(el("p","Verification unavailable — no action permitted."));list.append(card);return;}
  const deadline=new Date(row.deadline).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"});
  card.append(el("p","Cutoff: "+deadline),el("p",row.challenger_name+": "+describe(row.challenger)),el("p",row.opponent_name+": "+describe(row.opponent)));
  if(row.status==="played-awaiting-worker"){card.append(el("p","Both scores are verified. Automatic result processing is pending."));list.append(card);return;}
  if(row.status!=="cutoff-review-required"){list.append(card);return;}
  const preview=el("p","Proposed announcement: "+row.announcement);preview.style.color="#8cff9c";card.append(preview);
  const label=document.createElement("label"),check=document.createElement("input");check.type="checkbox";
  label.append(check,document.createTextNode(" I checked iScored: all potentially qualifying on-time submissions for this Duel have been reviewed, and no eligible score is awaiting approval."));
  const confirm=el("button","CONFIRM NO-SHOW + QUEUE RESULT PUSH");confirm.type="button";confirm.disabled=true;
  check.addEventListener("change",()=>{confirm.disabled=!check.checked||busy;});
  confirm.addEventListener("click",async()=>{
   if(!check.checked||busy||!section.isConnected)return;
   const ticket=++generation;busy=true;refresh.disabled=true;confirm.disabled=true;check.disabled=true;
   status.textContent="Rechecking the approved scores before recording the result…";
   try{
    const result=await request({action:"confirm",duel_id:row.id,confirm_queue:true,challenger:row.challenger,opponent:row.opponent});
    if(ticket!==generation||!section.isConnected)return;
    status.textContent="Recorded: "+result.result.detail+" Push queued for the next minute.";
    list.replaceChildren(); // Discard all snapshots after a mutation.
   }catch(error){
    if(ticket===generation&&section.isConnected){status.textContent=error.message;list.replaceChildren();}
   }finally{if(ticket===generation&&section.isConnected){busy=false;refresh.disabled=false;}}
  });
  card.append(label,confirm);list.append(card);
 }
 refresh.addEventListener("click",async()=>{
  if(busy||!section.isConnected)return;
  const ticket=++generation;busy=true;refresh.disabled=true;list.replaceChildren();status.textContent="Checking verified score evidence…";
  try{
   const data=await request({action:"list"});
   if(ticket!==generation||!section.isConnected)return;
   if(!Array.isArray(data.duels))throw Error("Invalid review queue.");
   status.textContent=data.duels.length?data.duels.length+" Duel(s) at cutoff — review each against iScored.":"No accepted Duels require cutoff review.";
   data.duels.forEach(render);
  }catch(error){if(ticket===generation&&section.isConnected)status.textContent=error.message;}
  finally{if(ticket===generation&&section.isConnected){busy=false;refresh.disabled=false;}}
 });
 return section;
}