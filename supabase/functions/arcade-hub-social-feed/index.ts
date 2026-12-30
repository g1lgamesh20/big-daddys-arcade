// Authenticated, read-only social timeline. The DB RPC performs the active-Player-Pass check.
const origin="https://g1lgamesh20.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"private, no-store","Vary":"Origin"};
const send=(status:number,payload:object)=>new Response(JSON.stringify(payload),{status,headers});
let scores=new Map<string,{recipient:string,game:string}>(),checked=0;
let refreshing:Promise<void>|null=null;
async function refreshScoreOwners(){
 if(Date.now()-checked<300000)return;
 if(refreshing)return refreshing;
 refreshing=(async()=>{
  try{
   const res=await fetch("https://www.iScored.info/api/G1LGAMESH/getAllScores",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000)});
   if(!res.ok)throw Error("score feed");
   const body=await res.json();if(!Array.isArray(body?.scores))throw Error("score feed");
   const next=new Map<string,{recipient:string,game:string}>(),conflicts=new Set<string>();
   for(const row of body.scores){
    const id=String(row?.id??""),name=String(row?.name??"").trim().toUpperCase(),game=String(row?.gameName??"").slice(0,120);
    if(!/^\d+$/.test(id)||!name||!game)continue;
    const prev=next.get(id);if(prev&&(prev.recipient!==name||prev.game!==game))conflicts.add(id);
    next.set(id,{recipient:name,game});
   }
   for(const id of conflicts)next.delete(id);
   scores=next;
  }catch{/* Display historical metadata from the app, or the score ID, rather than hiding the interaction. */}
  finally{checked=Date.now();}
 })();
 try{await refreshing;}finally{refreshing=null;}
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return send(403,{ok:false});
 const auth=req.headers.get("authorization"),url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY");
 if(!auth||!/^Bearer \S+$/.test(auth)||!url||!anon)return send(401,{ok:false});
 try{
  const body=await req.json(),offset=body?.offset??0;
  if(!Number.isSafeInteger(offset)||offset<0)return send(400,{ok:false});
  const rpc=()=>fetch(url+"/rest/v1/rpc/arcade_hub_social_page",{method:"POST",headers:{apikey:anon,Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify({p_offset:offset}),signal:AbortSignal.timeout(10000)});
  const res=await rpc();if(!res.ok)return send(res.status===401?401:res.status===403?403:503,{ok:false});
  const page=await res.json();if(page?.ok!==true||!Array.isArray(page.items))return send(503,{ok:false});
  if(page.items.some((x:any)=>/^score:\d+$/.test(x.target))){
   await refreshScoreOwners();
   for(const item of page.items){if(/^score:\d+$/.test(item.target)){const metadata=scores.get(item.target.slice(6));if(metadata)Object.assign(item,metadata);}}
  }
  // Recheck membership after an external fetch; no service-role credential is needed.
  const verify=await fetch(url+"/rest/v1/rpc/arcade_my_player_pass_role",{method:"POST",headers:{apikey:anon,Authorization:auth,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(5000)});
  if(!verify.ok)return send(403,{ok:false});const role=await verify.json();
  if(!/^[A-Z0-9 ]{1,3}$/.test((Array.isArray(role)?role[0]:role)?.iscored_handle||""))return send(403,{ok:false});
  return send(200,page);
 }catch{return send(503,{ok:false});}
});