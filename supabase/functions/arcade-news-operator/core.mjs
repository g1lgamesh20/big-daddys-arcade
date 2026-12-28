// Only these two workflows can be dispatched. Never accept a repository, ref or path from a caller.
export const PUBLISH = "arcade-bulletin.yml";
export const MANAGE = "arcade-bulletin-manage.yml";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ORIGIN = "https://g1lgamesh20.github.io";
const headers = { "Content-Type":"application/json", "Cache-Control":"no-store",
  "Access-Control-Allow-Origin":ORIGIN, "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-supabase-api-version",
  "Access-Control-Allow-Methods":"POST, OPTIONS", "Vary":"Origin" };
const json=(status,data)=>new Response(JSON.stringify(data), {status,headers});
export function authorized(user,role) {
  return !!user && user.is_anonymous===false && Array.isArray(user.app_metadata?.providers)
    && user.app_metadata.providers.includes("github") && role?.iscored_handle==="DON" && role.is_admin===true;
}
export function parseAction(raw) {
  if(!raw || typeof raw!=="object" || Array.isArray(raw)) return null;
  if(raw.action==="list") return {action:"list"};
  if(raw.action==="status" && Number.isSafeInteger(raw.run_id) && raw.run_id>0) return {action:"status",run_id:raw.run_id};
  if(typeof raw.bulletin_id!=="string"||!UUID.test(raw.bulletin_id)) return null;
  if(raw.action==="delete" && raw.confirm_delete===true) return {action:"delete",bulletin_id:raw.bulletin_id};
  if(raw.action!=="publish" || typeof raw.title!=="string" || typeof raw.message!=="string" || typeof raw.send_push!=="boolean") return null;
  const title=raw.title.trim(),message=raw.message.trim();
  if(!title||[...title].length>80||!message||[...message].length>240) return null;
  return {action:"publish",bulletin_id:raw.bulletin_id,title,message,send_push:raw.send_push};
}
export function workflowRequest(a) {
  if(a.action==="publish") return {workflow:PUBLISH,body:{ref:"main",inputs:{title:a.title,message:a.message,send_push:a.send_push,bulletin_id:a.bulletin_id}}};
  if(a.action==="delete") return {workflow:MANAGE,body:{ref:"main",inputs:{action:"delete",bulletin_id:a.bulletin_id,confirm_delete:true}}};
  throw new Error("Unsupported dispatch");
}
export function createHandler({authenticate,list,dispatch,status}) {
  return async req=>{
    if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
    if(req.method!=="POST") return json(405,{ok:false,error:"Method not allowed."});
    if(req.headers.has("Origin") && req.headers.get("Origin")!==ORIGIN) return json(403,{ok:false,error:"Invalid origin."});
    const token=req.headers.get("Authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if(!token) return json(401,{ok:false,error:"Sign in as DON."});
    let identity;
    try{identity=await authenticate(token);}catch{return json(503,{ok:false,error:"Unable to verify operator access."});}
    if(!identity || !authorized(identity.user,identity.role)) return json(403,{ok:false,error:"Verified DON administrator access required."});
    let a;
    try{const body=await req.text();if(body.length>4096)throw Error();a=parseAction(JSON.parse(body));}catch{}
    if(!a)return json(400,{ok:false,error:"Invalid news request."});
    try{
      if(a.action==="list")return json(200,{ok:true,bulletins:await list()});
      if(a.action==="status")return json(200,{ok:true,...await status(a.run_id)});
      if(a.action==="delete" && !(await list()).some(b=>b.id===a.bulletin_id)) return json(200,{ok:true,already_done:true});
      if(a.action==="publish"){
        const existing=(await list()).find(b=>b.id===a.bulletin_id);
        if(existing){
          if(existing.title!==a.title||existing.message!==a.message)return json(409,{ok:false,error:"This request ID already belongs to another post."});
          return json(200,{ok:true,already_done:true});
        }
      }
      const result=await dispatch(workflowRequest(a));
      return json(200,{ok:true,queued:true,run_id:result.run_id??null});
    }catch{
      // A network failure can occur after dispatch acceptance; never retry automatically.
      return json(503,{ok:false,error:"Could not confirm the operation. Refresh the news list before trying again."});
    }
  };
}
