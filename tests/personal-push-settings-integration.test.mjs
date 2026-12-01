import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const integration=await readFile(new URL("../player-pass-integration.js",import.meta.url),"utf8");
const startup=await readFile(new URL("../player-pass-startup.js",import.meta.url),"utf8");
const ui=await readFile(new URL("../player-push-settings-ui.js",import.meta.url),"utf8");
test("deferred settings UI is not mounted in Player Pass",()=>{
 assert.doesNotMatch(integration,/mountPlayerPushSettings|player-push-settings-ui/);
 assert.doesNotMatch(integration,/pushSettings/);
});
test("existing Player Pass lifecycle remains present",()=>{
 assert.match(integration,/pass = mountPlayerPass/);
 assert.match(integration,/pass\?\.remove\(\)/);
 assert.match(integration,/pass\.remove\(\)/);
});
test("personal push remains OFF pending approval",()=>{
 assert.match(startup,/const PERSONAL_PUSH_ENABLED = false/);
 assert.match(ui,/enabled=false/);
});
test("deferred UI does not affect existing OneSignal bell",()=>{
 assert.doesNotMatch(integration,/OneSignalDeferred|Slidedown\.promptPush/);
 assert.doesNotMatch(ui,/OneSignalDeferred|Slidedown\.promptPush/);
});
