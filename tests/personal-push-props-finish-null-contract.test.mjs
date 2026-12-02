import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const base=new URL("../supabase/review-only/",import.meta.url);
const worker=await readFile(new URL("personal-push-worker-rpc.sql",base),"utf8");
const props=await readFile(new URL("personal-push-props-digest-rpc.sql",base),"utf8");
test("both finish RPCs reject NULL and unknown statuses",()=>{
 for(const sql of [worker,props]){
  assert.match(sql,/if p_status is null or p_status not in \('sent','failed','suppressed'\) then/);
  assert.match(sql,/and .*status='reserved'/);
 }
});
test("Props claim requires cutoff and a two-hour maturation window",()=>{
 assert.match(props,/if p_cutoff is null or p_limit is null/);
 assert.match(props,/o\.occurred_at>=p_cutoff/);
 assert.match(props,/o\.due_at>=o\.occurred_at\+interval '2 hours'/);
 assert.match(props,/if v_count=0 or v_count>p_limit then return/);
});
test("Props claim and finish restricted to service role",()=>{
 assert.match(props,/revoke all on function public\.arcade_personal_push_props_claim/);
 assert.match(props,/revoke all on function public\.arcade_personal_push_props_finish/);
 assert.match(props,/grant execute on function public\.arcade_personal_push_props_claim\(timestamptz,integer\) to service_role/);
 assert.match(props,/grant execute on function public\.arcade_personal_push_props_finish\(bigint,text,text,text\) to service_role/);
});
