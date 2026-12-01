import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const sql=await readFile(new URL("../supabase/review-only/personal-push-props-digest-rpc.sql",import.meta.url),"utf8");
test("Props reservation is service-role-only and serialized per recipient",()=>{
 assert.match(sql,/for update of p skip locked limit 1/i);
 assert.match(sql,/primary key references arcade_private\.personal_push_outbox\(id\)/i);
 assert.match(sql,/grant execute on function public\.arcade_personal_push_props_claim\(timestamptz,integer\) to service_role/i);
 assert.match(sql,/revoke all on function public\.arcade_personal_push_props_claim\(timestamptz,integer\)/i);
});
test("every claim query requires due time and two-hour delay",()=>{
 const queries=sql.split(/where o\.recipient_player_id=v_player|where o\.recipient_player_id=p\.id/i).slice(1,4);
 assert.equal(queries.length,3);
 for(const q of queries){
   const section=q.split(";")[0];
   assert.match(section,/o\.due_at<=now\(\)/i);
   assert.match(section,/o\.due_at>=o\.occurred_at\+interval '2 hours'/i);
 }
});
test("digest finalization rejects incomplete item transitions",()=>{
 assert.match(sql,/if v_count<>v_expected then raise exception/i);
 assert.match(sql,/where d\.id=p_digest_id and d\.status='reserved'/i);
 assert.match(sql,/and o\.status='reserved'/i);
});
