/* Pure server-side planner for two-hour Give Props digests.
 * No DB, provider calls, scheduling or cursor advancement.
 * Input must be verified, due outbox rows scoped to a single recipient.
 */
const validDate=s=>typeof s==="string"&&Number.isFinite(Date.parse(s));
const validHandle=s=>typeof s==="string"&&/^[A-Z0-9 ]{1,24}$/.test(s);
const validId=v=>Number.isSafeInteger(v)&&v>0;
export function planDuePropsDigests(rows,{now,activationCutoff,maxRows=500}={}){
  if(!Array.isArray(rows)||!validDate(now)||!validDate(activationCutoff)||
     !Number.isSafeInteger(maxRows)||maxRows<1||maxRows>5000)
    throw new Error("Invalid Props digest planning inputs");
  if(rows.length>maxRows)throw new Error("Props digest page exceeds safe bound");
  const n=Date.parse(now),cutoff=Date.parse(activationCutoff),groups=new Map(),seen=new Map();
  for(const row of rows){
    if(!row||row.kind!=="medal_props"||row.status!=="pending"||
       !validId(row.id)||!validHandle(row.recipient_handle)||
       typeof row.event_key!=="string"||!/^medal-props:reaction-event:[1-9][0-9]*$/.test(row.event_key)||
       !validDate(row.occurred_at)||!validDate(row.due_at))continue;
    const occurred=Date.parse(row.occurred_at),due=Date.parse(row.due_at);
    if(occurred<cutoff||occurred>n||due>n||due<occurred+2*60*60*1000)continue;
    const key=row.recipient_handle+"|"+row.event_key;
    if(seen.has(key)) {
      // An event key must never ambiguously refer to different outbox rows.
      if(seen.get(key)!==row.id)throw new Error("Conflicting Props event key");
      continue;
    }
    seen.set(key,row.id);
    if(!groups.has(row.recipient_handle))groups.set(row.recipient_handle,[]);
    groups.get(row.recipient_handle).push(row);
  }
  return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([recipient,items])=>{
    items.sort((a,b)=>a.id-b.id);
    return {
      recipient_handle:recipient,source_ids:items.map(x=>x.id),
      count:items.length,title:"🙌 THE ARCADE LOVES YOU!",
      body:"You received "+items.length+" new Props on your medals!",
      target_url:"https://g1lgamesh20.github.io/big-daddys-arcade/#medal-club",
      ready_at:now
    };
  });
}
