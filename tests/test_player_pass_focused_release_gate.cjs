#!/usr/bin/env node
// Focused release preview is inert on ordinary visits, and robot cannot bypass DON authorization.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html","utf8");
assert.match(html, /id="arcade-player-pass-preview-bootstrap"/, "Guarded bootstrap must exist");
assert.match(html, /get\("player_pass_preview"\) === "1"/, "Startup must require explicit opt-in");
assert.match(html, /import\("\.\/player-pass-startup\.js"\)/, "Only guarded bootstrap may load Player Pass startup");
assert.ok(!/<script[^>]+src="player-pass-startup\.js"/.test(html), "No unconditional startup script");
assert.ok(html.includes('id="arcade-secret-robot"'), "Existing robot element must remain");
assert.ok(html.includes('id="arcade-developer-template"'), "Existing Developer Room template must remain");
const robotStart = html.indexOf("const robot=document.getElementById('arcade-secret-robot')");
assert.ok(robotStart >= 0, "Robot gesture handler must exist");
const robotUnlock = html.slice(robotStart).match(/const unlock=\(\)=>\{([\s\S]*?)\n \};/);
assert.ok(robotUnlock, "Robot unlock must be inspectable");
assert.match(robotUnlock[1], /cancel\(\);return;/, "Robot gesture must not bypass authorization");
assert.ok(html.includes("arcade-easter-egg-discovered"), "Existing Space Invader discovery must remain");
assert.match(html, /id = "arcade-player-pass-open"/, "Player Pass must remain accessible in Control Panel");
assert.match(html, /id = "arcade-player-pass-invitation"/, "First-visit invitation must exist");
assert.match(html, /MAYBE LATER/, "Invitation must have a skip option");
assert.match(html, /arcade-player-pass-invitation-dismissed-v1/, "Dismissal must persist per browser");
assert.match(html, /if \(!activated && !dismissed\) showInvite\(\)/, "Already activated players must not be prompted");
assert.match(html, /PLAYER PASS  ✅ CONNECTED/, "Connected indicator must be present");
assert.match(html, /setConnected\(activated\)/, "Initial connected indicator must reflect server verification");
assert.match(html, /arcade_my_player_pass_role/, "Connected indicator must use server-verified role");
assert.match(html, /connectionGeneration/, "Status refresh must guard against stale async responses");
assert.match(html, /userData\?\.user\?\.id !== expectedUser/, "Status refresh must verify authenticated user");
assert.match(html, /openButton\.addEventListener\("click",\(\) => \{ void refreshConnection\(\); \}\)/, "Control Panel button must refresh verified status");
console.log("Focused Player Pass opt-in homepage and legacy robot access gate passed.");
