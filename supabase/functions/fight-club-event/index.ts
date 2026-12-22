import {createClient} from "npm:@supabase/supabase-js@2";
import {enabledMultiplayerPool,multiplayerFormats,pickMultiplayer,buildMultiplayerRecord,officialMultiplayerRoll,MULTIPLAYER_LABELS} from "./multiplayer-selection.mjs";
import {playableIds,filterLegacyPools,filterMultiplayerPool} from "./tag-eligibility.mjs";
const origin="https://g1lgamesh20.github.io",base=origin+"/big-daddys-arcade/";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:object)=>new Response(JSON.stringify(data),{status,headers});
const preferred=["","","mortal_kombat","king","tag_team","boss_raid","three_lives","boss_raid","mortal_kombat","three_lives","relay","boss_raid","relay","king","tag_team","relay"];
const alternative=["","","king","boss_battle","mortal_kombat","king","tag_team","king","tag_team","boss_raid","tag_team","king","tag_team","boss_raid","relay","boss_raid"];
const labels:Record<string,string>={mortal_kombat:"Mortal Kombat",king:"King of the Arcade",tag_team:"Mystery Tag Team",boss_raid:"Boss Raid",three_lives:"Three Lives, Three Legends",relay:"Arcade Relay",boss_battle:"Boss Battle"};
const rand=(n:number)=>Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*n);
function shuffle<T>(a:T[]){a=[...a];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
function week(){const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));const d=new Date(p.year+"-"+p.month+"-"+p.day+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+3)%7);return d.toISOString().slice(0,10);}
async function load(path:string){const r=await fetch(base+path+"?t="+Date.now(),{signal:AbortSignal.timeout(12000),cache:"no-store"});if(!r.ok)throw Error("feed unavailable");return await r.json();}
// New profiles fail closed. Existing formats remain available even if the new catalog is unavailable.
async function multiplayerPool(n:number,enabled:boolean,allowed:Set<string>){
 if(!enabled)return [];
 try{return filterMultiplayerPool(enabledMultiplayerPool(await load("fight-club-multiplayer-catalog.json"),n),allowed);}
 catch{return [];}
}
function options(r:any):Record<string,string[]>{
 if(r.teams?.length)return Object.fromEntries(r.teams.map((t:any)=>[t.id,t.players]));
 if(r.event_id==="boss_raid")return {boss:[r.boss],challengers:r.order.filter((p:string)=>p!==r.boss)};
 return Object.fromEntries(r.participants.map((p:string)=>[p,[p]]));
}
// Bonus eligibility follows the existing format constraints; the official draw is unchanged.
function eligible(n:number){
 if(!Number.isInteger(n)||n<2||n>15)return [];
 return Object.keys(labels).filter(e=>e==="king"||(e==="boss_battle"&&n>=3)||(e==="boss_raid"&&n>=5)||(e==="mortal_kombat"&&[2,4,8].includes(n))||(e==="three_lives"&&[6,9].includes(n))||(e==="tag_team"&&n>=4&&n%2===0)||(e==="relay"&&n>=4&&(n%2===0||n%3===0)));
}
function bonusRound(players:string[],event:string,pools:any,previous:any){
 const n=players.length,order=shuffle(players),size=event==="three_lives"||(event==="relay"&&n%3===0)?3:2;
 const teams=[];let boss=null;
 if(["three_lives","relay","tag_team"].includes(event)){if(n%size)throw Error("uneven teams");for(let i=0;i<n;i+=size)teams.push({id:"team"+(i/size+1),players:order.slice(i,i+size)});}
 if(event==="boss_battle"||event==="boss_raid")boss=order[0];
 const old=new Set((previous.games||[]).map((g:any)=>String(g.id)));
 const pool=pools.pools[event],count=event==="relay"?size:1;
 if(!Array.isArray(pool)||pool.length<count)throw Error("empty pool");
 const fresh=pool.filter((g:any)=>!old.has(String(g.id)));
 const games=shuffle(fresh).concat(shuffle(pool.filter((g:any)=>old.has(String(g.id))))).slice(0,count);
 const record:any={attendance:n,event_id:event,event_name:labels[event],participants:players,order,teams,boss,games,status:"open"};
 if(event==="boss_raid"){record.boss_hp=Math.max(1,n-4);record.shared_lives=3;}
 if(event==="mortal_kombat")record.bracket=Array.from({length:n/2},(_,i)=>order.slice(i*2,i*2+2));
 return record;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),operator=Deno.env.get("PLAYER_PASS_OPERATOR_USER_ID");
 if(!url||!key||!operator)return reply(503,{ok:false});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 if(req.method==="GET"){
  const {data,error}=await db.from("arcade_fight_club_events").select("week,record,revision").order("week",{ascending:false});
  return error?reply(503,{ok:false}):reply(200,{ok:true,events:data});
 }
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply(403,{ok:false});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return reply(401,{ok:false});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.id!==operator||user.is_anonymous===true||!user.app_metadata?.providers?.includes("github"))return reply(403,{ok:false});
 const {data:admin,error:adminError}=await db.rpc("arcade_operator_is_active_admin",{p_auth_user_id:user.id});
 if(adminError||admin!==true)return reply(403,{ok:false});
 try{
  const input=await req.json();
  if(input.action==="authorize")return reply(200,{ok:true,operator:true});
  const current=week();
  if(input.week!==current)return reply(409,{ok:false,reason:"week-changed"});
  const feed=await load("thursday-challenge.json");
  if(feed.week!==current||feed.status!=="frozen"||feed.event!=="fight_club")return reply(409,{ok:false,reason:"fight-club-not-open"});
  const {data:existing,error:readError}=await db.from("arcade_fight_club_events").select("record,revision").eq("week",current).maybeSingle();
  if(readError)throw Error("database");
  // One-time fellowship attendance is separate from official competition participation.
  if(input.action==="christmas_attendance"){
   if(current!=="2026-12-17")return reply(409,{ok:false,reason:"fellowship-not-open"});
   if(input.revision!==(existing?.revision??0))return reply(409,{ok:false,reason:"refresh-required"});
   const players=input.players;
   if(!Array.isArray(players)||players.length>50||players.some(p=>typeof p!=="string"||!/^[A-Z0-9 ]{1,24}$/.test(p))||new Set(players).size!==players.length)return reply(400,{ok:false,reason:"invalid-roster"});
   const legends=await load("legends.json"),allowed=new Set(legends.standings.map((x:any)=>String(x.player).trim().toUpperCase()));
   if(players.some(p=>!allowed.has(p)))return reply(400,{ok:false,reason:"unknown-player"});
   const record={...(existing?.record||{status:"attendance_only",order:[],participants:[],games:[]}),christmas_fellowship_attendees:players};
   const query=existing?db.from("arcade_fight_club_events").update({record,revision:existing.revision+1,updated_at:new Date().toISOString()}).eq("week",current).eq("revision",existing.revision):db.from("arcade_fight_club_events").insert({week:current,record});
   const {data,error}=await query.select("week,record,revision").maybeSingle();
   return error||!data?reply(409,{ok:false,reason:"refresh-required"}):reply(200,{ok:true,event:data});
  }
  if(input.action==="eligible"){
   const n=input.attendance;
   if(!Number.isInteger(n)||n<2||n>15)return reply(400,{ok:false,reason:"invalid-attendance"});
   const playable=playableIds(await load("iscored-game-tags.json"));
   const pool=await multiplayerPool(n,Deno.env.get("FIGHT_CLUB_MM_BONUS")==="true",playable);
   const choices=[...eligible(n),...multiplayerFormats(pool)];
   const record=existing?.record,last=record?.bonus_rounds?.at(-1)||record;
   const sameAvailable=last&&choices.includes(last.event_id)&&(!Object.hasOwn(MULTIPLAYER_LABELS,last.event_id)||!!pickMultiplayer(pool,()=>0,{format:last.event_id,previous:last,requireNewGame:true}));
   return reply(200,{ok:true,choices:choices.map(id=>({id,label:labels[id]||MULTIPLAYER_LABELS[id]})),same_available:!!sameAvailable});
  }
  if(input.action==="begin"){
   if(existing&&existing.record.status!=="attendance_only")return reply(409,{ok:false,reason:"attendance-already-locked"});
   if(existing&&input.revision!==existing.revision)return reply(409,{ok:false,reason:"refresh-required"});
   const players=input.players;
   if(!Array.isArray(players)||players.length<2||players.length>15||players.some(p=>typeof p!=="string"||!/^[A-Z0-9 ]{1,24}$/.test(p))||new Set(players).size!==players.length)return reply(400,{ok:false,reason:"invalid-roster"});
   const [legends,rawPools,tags]=await Promise.all([load("legends.json"),load("fight-club-game-pools.json"),load("iscored-game-tags.json")]);
   const playable=playableIds(tags),pools=filterLegacyPools(rawPools,playable);
   const allowed=new Set(legends.standings.map((x:any)=>String(x.player).trim().toUpperCase()));
   if(players.some(p=>!allowed.has(p)))return reply(400,{ok:false,reason:"unknown-player"});
   const n=players.length,a=preferred[n],b=alternative[n];
   const {data:prior,error:priorError}=await db.from("arcade_fight_club_events").select("record").lt("week",current).order("week",{ascending:false}).limit(1);
   if(priorError)throw Error("history");
   const last=prior?.[0]?.record?.event_id;
   const officialPercent=Deno.env.get("FIGHT_CLUB_MM_OFFICIAL_PERCENT");
   const newPool=await multiplayerPool(n,Deno.env.get("FIGHT_CLUB_MM_OFFICIAL")==="true"&&!!officialPercent,playable);
   // Preserve legacy draw exactly unless a valid, explicitly configured new-format roll succeeds.
   const newSelection=officialMultiplayerRoll(newPool,officialPercent,rand)?pickMultiplayer(newPool,rand,{previous:prior?.[0]?.record}):null;
   if(newSelection){
    const record:any=buildMultiplayerRecord(newSelection,players,shuffle);
    if(existing)record.christmas_fellowship_attendees=existing.record.christmas_fellowship_attendees||[];
    const query=existing?db.from("arcade_fight_club_events").update({record,revision:existing.revision+1,updated_at:new Date().toISOString()}).eq("week",current).eq("revision",existing.revision):db.from("arcade_fight_club_events").insert({week:current,record});
    const {data,error}=await query.select("week,record,revision").maybeSingle();
    return error||!data?reply(409,{ok:false,reason:"attendance-already-locked"}):reply(200,{ok:true,event:data});
   }
   const event=rand(last===a?2:4)===0?b:a;
   const order=shuffle<string>(players),size=event==="three_lives"||(event==="relay"&&n%3===0)?3:2;
   const teams=[];let boss=null;
   if(["three_lives","relay","tag_team"].includes(event)){if(n%size)throw Error("uneven teams");for(let i=0;i<n;i+=size)teams.push({id:"team"+(i/size+1),players:order.slice(i,i+size)});}
   if(event==="boss_battle"||event==="boss_raid")boss=order[0];
   const pool=pools.pools[event];if(!Array.isArray(pool)||pool.length<(event==="relay"?size:1))throw Error("empty pool");
   const record:any={attendance:n,event_id:event,event_name:labels[event],participants:players,order,teams,boss,games:shuffle(pool).slice(0,event==="relay"?size:1),status:"open"};
   if(event==="boss_raid"){record.boss_hp=Math.max(1,n-4);record.shared_lives=3;}
   if(event==="mortal_kombat")record.bracket=Array.from({length:n/2},(_,i)=>order.slice(i*2,i*2+2));
   if(existing)record.christmas_fellowship_attendees=existing.record.christmas_fellowship_attendees||[];
   const query=existing?db.from("arcade_fight_club_events").update({record,revision:existing.revision+1,updated_at:new Date().toISOString()}).eq("week",current).eq("revision",existing.revision):db.from("arcade_fight_club_events").insert({week:current,record});
   const {data,error}=await query.select("week,record,revision").maybeSingle();
   return error?reply(409,{ok:false,reason:"attendance-already-locked"}):reply(200,{ok:true,event:data});
  }
  if(["replay","bonus_finish","bonus_correct","end_night"].includes(input.action)){
   if(!existing||input.revision!==existing.revision)return reply(409,{ok:false,reason:"refresh-required"});
   const record=existing.record,rounds=[...(record.bonus_rounds||[])],last=rounds.at(-1)||record;
   if(record.status!=="completed")return reply(409,{ok:false,reason:"official-event-not-completed"});
   if(record.replay_closed&&input.action!=="bonus_correct")return reply(409,{ok:false,reason:"night-ended"});
   let updated={...record};
   if(input.action==="replay"){
    if(last.status!=="completed")return reply(409,{ok:false,reason:"finish-current-round"});
    const players=input.players;
    if(!Array.isArray(players)||players.length<2||players.length>15||players.some(p=>typeof p!=="string"||!/^[A-Z0-9 ]{1,24}$/.test(p))||new Set(players).size!==players.length)return reply(400,{ok:false,reason:"invalid-roster"});
    const playable=playableIds(await load("iscored-game-tags.json"));
    const newPool=await multiplayerPool(players.length,Deno.env.get("FIGHT_CLUB_MM_BONUS")==="true",playable);
    const choices=[...eligible(players.length),...multiplayerFormats(newPool)];
    const event=input.mode==="same"?last.event_id:input.mode==="choose"?input.event_id:input.mode==="random"?choices[rand(choices.length)]:null;
    if(!event||!choices.includes(event))return reply(400,{ok:false,reason:"event-ineligible"});
    const [legends,rawPools]=await Promise.all([load("legends.json"),load("fight-club-game-pools.json")]);
    const pools=filterLegacyPools(rawPools,playable);
    const allowed=new Set(legends.standings.map((x:any)=>String(x.player).trim().toUpperCase()));
    if(players.some(p=>!allowed.has(p)))return reply(400,{ok:false,reason:"unknown-player"});
    if(Object.hasOwn(MULTIPLAYER_LABELS,event)){
     const selection=pickMultiplayer(newPool,rand,{format:event,previous:last,requireNewGame:input.mode==="same"});
     if(!selection)return reply(400,{ok:false,reason:"no-eligible-new-game"});
     rounds.push(buildMultiplayerRecord(selection,players,shuffle));
    }else rounds.push(bonusRound(players,event,pools,last));
   }else if(input.action==="end_night"){
    if(last.status!=="completed")return reply(409,{ok:false,reason:"finish-current-round"});
    updated.replay_closed=true;
   }else{
    if(!rounds.length)return reply(409,{ok:false,reason:"no-bonus-round"});
    const choices=options(last);
    if(typeof input.winner!=="string"||!Object.hasOwn(choices,input.winner))return reply(400,{ok:false,reason:"invalid-winner"});
    if((input.action==="bonus_correct")!==(last.status==="completed"))return reply(409,{ok:false,reason:"wrong-round-status"});
    rounds[rounds.length-1]={...last,status:"completed",winner:input.winner,winners:choices[input.winner]};
   }
   updated.bonus_rounds=rounds;
   const {data,error}=await db.from("arcade_fight_club_events").update({record:updated,revision:existing.revision+1,updated_at:new Date().toISOString()}).eq("week",current).eq("revision",existing.revision).select("week,record,revision").maybeSingle();
   return error||!data?reply(409,{ok:false,reason:"refresh-required"}):reply(200,{ok:true,event:data});
  }
  if(input.action==="finish"||input.action==="correct"){
   if(!existing||input.revision!==existing.revision)return reply(409,{ok:false,reason:"refresh-required"});
   const record=existing.record;if(record.status==="attendance_only")return reply(409,{ok:false,reason:"attendance-not-locked"});const choices=options(record);
   if(typeof input.winner!=="string"||!Object.hasOwn(choices,input.winner))return reply(400,{ok:false,reason:"invalid-winner"});
   if(input.action==="finish"&&record.status==="completed")return reply(409,{ok:false,reason:"already-completed"});
   if(input.action==="correct"&&record.status!=="completed")return reply(409,{ok:false,reason:"not-completed"});
   const updated={...record,status:"completed",winner:input.winner,winners:choices[input.winner]};
   const {data,error}=await db.from("arcade_fight_club_events").update({record:updated,revision:existing.revision+1,updated_at:new Date().toISOString()}).eq("week",current).eq("revision",existing.revision).select("week,record,revision").maybeSingle();
   return error||!data?reply(409,{ok:false,reason:"refresh-required"}):reply(200,{ok:true,event:data});
  }
  return reply(400,{ok:false});
 }catch{return reply(503,{ok:false,reason:"verification-unavailable"});}
});