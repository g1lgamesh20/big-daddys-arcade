import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const integration=await readFile(new URL("../player-pass-integration.js",import.meta.url),"utf8");
const startup=await readFile(new URL("../player-pass-startup.js",import.meta.url),"utf8");
const ui=await readFile(new URL("../player-push-settings-ui.js",import.meta.url),"utf8");
test("Player Pass integration mounts settings behind explicit OFF gate",()=>{
 assert.match(integration,/const PERSONAL_PUSH_SETTINGS_ENABLED = false/);
 assert.match(integration,/mountPlayerPushSettings\(\{\s*host, supabase, endpoint, enabled: PERSONAL_PUSH_SETTINGS_ENABLED/);
 assert.match(integration,/import \{ mountPlayerPushSettings \} from "\.\/player-push-settings-ui\.js"/);
});
test("failed initialization and normal destroy both remove settings",()=>{
 const calls=integration.match(/pushSettings\?\.destroy\(\)/g)||[];
 assert.equal(calls.length,2);
});
test("personal send and automatic subscription binding remain disabled",()=>{
 assert.match(startup,/const PERSONAL_PUSH_ENABLED = false/);
 assert.match(ui,/enabled=false/);
});
test("existing OneSignal UI remains separate from personal settings",()=>{
 assert.doesNotMatch(ui,/OneSignalDeferred|Slidedown\.promptPush/);
});
