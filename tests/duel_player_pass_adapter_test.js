// Offline simulated Player Pass RPC tests. Never calls Supabase.
import {createDuelSupabaseBackend} from "../duel-supabase-adapter.js";
const USER="11111111-1111-4111-8111-111111111111";
const OPPONENT="22222222-2222-4222-8222-222222222222";
const KEY="33333333-3333-4333-8333-333333333333";
const check=(v,m)=>{if(!v)throw Error(m);};
function fixture({anonymous=false,handle="ACE",failRole=false}={}){
 const calls=[];
 const supabase={
  auth:{async getUser(){return {data:{user:{id:USER,is_anonymous:anonymous}},error:null};}},
  async rpc(name,args){calls.push({name,args});
   if(name==="arcade_my_player_pass_role")return {data:failRole?null:{iscored_handle:handle},error:null};
   if(name==="arcade_duel_my_pending")return {data:[],error:null};
   if(name==="arcade_duel_eligible_opponents")return {data:[{id:OPPONENT,name:"RIVAL",eligible:true}],error:null};
   if(name==="arcade_duel_eligible_games")return {data:[{id:42,name:"PAC-MAN",eligible:true}],error:null};
   if(name==="arcade_duel_create")return {data:{ok:true,id:KEY,replayed:false},error:null};
   if(name==="arcade_duel_respond")return {data:{ok:true},error:null};
   throw Error("unexpected RPC "+name);
  }
 };
 return {backend:createDuelSupabaseBackend({supabase}),calls};
}
Deno.test("verified Player Pass unlocks only server RPC catalog",async()=>{
 const {backend,calls}=fixture();
 check(await backend.verify(),"verified user rejected");
 check(backend.isVerified(),"verified state missing");
 const [rivals,games]=await Promise.all([backend.listEligibleOpponents(),backend.listEligibleGames()]);
 check(rivals.length===1&&games[0].id===42,"catalog incorrect");
 check(calls.some(x=>x.name==="arcade_my_player_pass_role"),"role RPC missing");
});
Deno.test("anonymous Supabase auth with active Player Pass is valid",async()=>{\n const {backend,calls}=fixture({anonymous:true});\n check(await backend.verify(),"legitimate anonymous-auth Player Pass rejected");\n check(calls.some(x=>x.name==="arcade_my_player_pass_role"),"missing verified role check");\n});\nDeno.test("absent verified handle cannot unlock",async()=>{
 for(const opts of [{handle:""},{failRole:true}]{
  const {backend}=fixture(opts);
  check(!await backend.verify(),"unverified pass accepted");
  check(!backend.isVerified(),"unverified pass marked verified");
  let blocked=false;try{await backend.listMine();}catch{blocked=true;}
  check(blocked,"unverified inbox permitted");
 }
});
Deno.test("challenge issuance requires oath, eligible values and stable request key",async()=>{
 const {backend,calls}=fixture();await backend.verify();
 check(!(await backend.createInvitation({opponentId:OPPONENT,gameId:42,oathAccepted:false,requestKey:KEY})).ok,"missing oath accepted");
 check(!(await backend.createInvitation({opponentId:OPPONENT,gameId:0,oathAccepted:true,requestKey:KEY})).ok,"bad game accepted");
 check(!(await backend.createInvitation({opponentId:OPPONENT,gameId:42,oathAccepted:true,requestKey:"not-a-uuid"})).ok,"bad idempotency key accepted");
 check((await backend.createInvitation({opponentId:OPPONENT,gameId:42,oathAccepted:true,requestKey:KEY})).ok,"valid invitation rejected");
 const creates=calls.filter(x=>x.name==="arcade_duel_create");
 check(creates.length===1&&creates[0].args.p_request_key===KEY,"unsafe create RPC");
});
Deno.test("only supported decisions invoke response RPC",async()=>{
 const {backend,calls}=fixture();await backend.verify();
 check(!(await backend.respond({challengeId:KEY,action:"override"})).ok,"unsupported decision accepted");
 check((await backend.respond({challengeId:KEY,action:"accept"})).ok,"valid response rejected");
 check(calls.filter(x=>x.name==="arcade_duel_respond").length===1,"unexpected response RPC");
});
Deno.test("revocation locks all RPCs and clears verified state",async()=>{
 const {backend,calls}=fixture();await backend.verify();backend.revoke();
 check(!backend.isVerified(),"revocation ineffective");
 let blocked=false;try{await backend.listEligibleGames();}catch{blocked=true;}
 check(blocked,"revoked game access allowed");
 check(!(await backend.respond({challengeId:KEY,action:"accept"})).ok,"revoked response accepted");
 check(!calls.some(x=>x.name==="arcade_duel_respond"),"revoked RPC sent");
});
Deno.test("revocation during pending authentication prevents stale verification",async()=>{
 let release;
 const wait=new Promise(resolve=>release=resolve);
 const supabase={auth:{async getUser(){await wait;return {data:{user:{id:USER,is_anonymous:false}}};}},async rpc(){return {data:{iscored_handle:"ACE"}};}};
 const backend=createDuelSupabaseBackend({supabase});
 const pending=backend.verify();backend.revoke();release();
 check(!await pending,"stale verification succeeded");
 check(!backend.isVerified(),"revoked user restored");
});
