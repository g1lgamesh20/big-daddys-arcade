import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const ui=await readFile(new URL("../player-push-settings-ui.js",import.meta.url),"utf8");
test("personal settings are isolated and disabled by default",()=>{
 assert.match(ui,/enabled=false/);
 assert.match(ui,/if\(!enabled\)return \{refresh:async\(\)=>false,destroy\(\)\{\}\}/);
 assert.doesNotMatch(ui,/OneSignal\.User|Slidedown\.promptPush/);
});
test("UI derives authorization from Supabase session",()=>{
 assert.match(ui,/supabase\.auth\.getSession\(\)/);
 assert.match(ui,/Authorization:"Bearer "\+data\.session\.access_token/);
 assert.doesNotMatch(ui,/player_id\s*:/);
});
test("only the two approved toggles are submitted",()=>{
 assert.match(ui,/data-kind="medal_trash_talk"/);
 assert.match(ui,/data-kind="medal_props"/);
 assert.match(ui,/action:"set",kind:control\.dataset\.kind,enabled:desired/);
});
test("unknown preference state hides controls and failures restore state",()=>{
 assert.match(ui,/result\?\.initialized!==true/);
 assert.match(ui,/switches\.hidden=true/);
 assert.match(ui,/control\.checked=!desired/);
});
