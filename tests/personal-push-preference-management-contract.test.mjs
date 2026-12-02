import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const sql=await readFile(new URL("../supabase/review-only/personal-push-preference-manage-rpc.sql",import.meta.url),"utf8");
const edge=await readFile(new URL("../supabase/functions/player-push-preferences/index.ts",import.meta.url),"utf8");
test("authenticated identity is resolved server side, never browser player ID",()=>{
 assert.match(edge,/auth\.getUser\(token\)/);
 assert.match(edge,/p_auth_user_id:identity\.user\.id/);
 assert.match(edge,/Unexpected field/);
 assert.match(sql,/d\.auth_user_id=p_auth_user_id and d\.revoked_at is null/);
});
test("preference updates require existing initialized row and boolean toggle",()=>{
 assert.match(sql,/if not found then raise exception 'Preferences not initialized'/);
 assert.match(sql,/p_enabled is null/);
 assert.match(edge,/typeof body\.enabled!=="boolean"/);
});
test("RPC is service-role-only, private preference table not browser writable",()=>{
 assert.match(sql,/revoke all on function public\.arcade_personal_push_manage_preference\(uuid,text,text,boolean\)/);
 assert.match(sql,/grant execute on function public\.arcade_personal_push_manage_preference\(uuid,text,text,boolean\)\s+to service_role/);
 assert.doesNotMatch(sql,/grant execute .* to authenticated/i);
});
test("request enforces origin, auth, content type and bounded payload",()=>{
 assert.match(edge,/req\.headers\.get\("origin"\)!==origin/);
 assert.match(edge,/Authentication required/);
 assert.match(edge,/raw\.length>512/);
 assert.match(edge,/JSON required/);
});

test("null action and null toggle kind are rejected explicitly by SQL",()=>{
 assert.match(sql,/p_action is null or p_action not in \('get','set'\)/);
 assert.match(sql,/p_kind is null or p_kind not in \('medal_props','medal_trash_talk'\)/);
});
