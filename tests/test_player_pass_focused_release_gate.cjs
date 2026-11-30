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
console.log("Focused Player Pass opt-in homepage and legacy robot access gate passed.");
