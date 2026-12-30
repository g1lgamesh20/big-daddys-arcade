// Validates public feed targets against authoritative sources before creating a private discussion.
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"private, no-store","Vary":"Origin"};
const send=(status:number,payload:object)=>new Response(JSON.stringify(payload),{status,headers});
const base="https://raw.githubusercontent.com/g1lgamesh20/big-daddys-arcade/main/";
const handle=(x:unknown)=>typeof x==="string"&&/^[A-Z0-9 ]{1,3}$/.test(x)&&Boolean(x.trim());
const secret=(type:unknown)=>typeof type!=="string"||type.startsWith("secret_")||["easter_egg","never_give_up"].includes(type);
async function json(url:string,options:RequestInit={}){
 const r=await fetch(url,{...options,cache:"no-store",signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("source unavailable");
 return await r.json();
}
function fightOwner(id:string,events:any[]){
 const [type,player]=id.split(":");if(!handle(player)||id!==type+":"+player)return null;
 const m=type.match(/^fight_club_(participation|streak|victory)(?:_(\d+))?$/);
 const bonus=type==="fight_club_second_wind",legacy=type==="legacy_fight_club_2026",christmas=type==="legacy_christmas_fellowship_2026";
 if(!m&&!bonus&&!legacy&&!christmas)return null;
 if(m&&!(m[1]==="participation"?[1,5,10,15,25,50]:m[1]==="streak"?[3,5,10,20]:[1,3,5,10,25]).includes(Number(m[2]||1)))return null;
 let participation=0,streak=0,best=0,victory=0,second=0;const seen=new Set();
 for(const row of [...events].sort((a,b)=>String(a.week).localeCompare(String(b.week)))){
  const e=row.record,day=row.week;
  if(christmas&&day==="2026-12-17"&&e?.christmas_fellowship_attendees?.includes(player))return player;
  if(e?.status!=="completed"||!Array.isArray(e.participants)||!Array.isArray(e.winners)||seen.has(day))continue;seen.add(day);
  const opening=e.participants.includes(player),b=(e.bonus_rounds||[]).some((r:any)=>r?.status==="completed"&&r.participants?.includes(player));
  if(opening||b){participation++;streak++;best=Math.max(best,streak);if(opening&&e.winners.includes(player))victory++;if(b)second++;if(legacy&&day==="2026-12-17")return player;}
  else streak=0;
 }
 const counts:any={participation,streak:best,victory};
 return (bonus&&second>0)||(m&&counts[m[1]]>=Number(m[2]||1))?player:null;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return send(403,{ok:false});
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("authorization");
 if(!url||!anon||!service||!auth||!/^Bearer \S+$/.test(auth))return send(401,{ok:false});
 try{
  await json(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth}});
  const role=await json(url+"/rest/v1/rpc/arcade_my_player_pass_role",{method:"POST",headers:{apikey:anon,Authorization:auth,"Content-Type":"application/json"},body:"{}"});
  if(!handle((Array.isArray(role)?role[0]:role)?.iscored_handle))return send(403,{ok:false});
 }catch{return send(403,{ok:false});}
 try{
  const body=await req.json(),key=body?.target;
  if(typeof key!=="string"||!/^(news|award):[A-Za-z0-9:_-]{1,175}$/.test(key))return send(400,{ok:false});
  const kind=key.slice(0,key.indexOf(":")),id=key.slice(key.indexOf(":")+1);
  const dbHeaders={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
  let owner:string|null=null;
  if(kind==="news"){
   const feed=await json(base+"arcade-news.json");
   if(feed?.bulletins?.some((b:any)=>b?.id===id&&typeof b?.title==="string"))owner="DON";
  }else{
   const feed=await json(base+"verified-challenge-awards.json");
   const a=feed?.awards?.find((x:any)=>(x?.id||x?.event_key)===id&&!secret(x?.type)&&handle(x?.player));
   if(a)owner=a.player;
   if(!owner&&id.startsWith("duel_")){
    const rows=await json(url+"/rest/v1/rpc/arcade_duel_permanent_awards",{method:"POST",headers:dbHeaders,body:"{}"});
    const row=rows.find((x:any)=>x.id===id&&!secret(x.type)&&handle(x.player));if(row)owner=row.player;
   }
   if(!owner&&id.startsWith("trivia_")){
    const [type,player,year]=id.split(":");
    if(handle(player)&&id===type+":"+player+(type==="trivia_year_360"?":"+year:"")){
     const params=new URLSearchParams({select:"type,player,date",type:"eq."+type,player:"eq."+player});
     const rows=await json(url+"/rest/v1/arcade_trivia_awards?"+params,{headers:dbHeaders});
     if(rows.some((x:any)=>type!=="trivia_year_360"||String(x.date).slice(0,4)===year))owner=player;
    }
   }
   if(!owner&&(id.startsWith("fight_club_")||id.startsWith("legacy_fight_club_")||id.startsWith("legacy_christmas_fellowship_"))){
    const fc=await json(url+"/functions/v1/fight-club-event",{headers:{apikey:anon}});if(fc?.ok&&Array.isArray(fc.events))owner=fightOwner(id,fc.events);
   }
  }
  if(!owner)return send(404,{ok:false});
  const registered=await json(url+"/rest/v1/rpc/arcade_activity_register",{method:"POST",headers:dbHeaders,body:JSON.stringify({p_key:key,p_recipient:owner})});
  return registered===true?send(200,{ok:true}):send(409,{ok:false});
 }catch{return send(503,{ok:false});}
});