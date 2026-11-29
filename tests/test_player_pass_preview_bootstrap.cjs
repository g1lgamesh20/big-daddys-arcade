#!/usr/bin/env node
// Guard against accidental Player Pass activation in the normal arcade.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html","utf8");
const match = html.match(/<script type="module" id="arcade-player-pass-preview-bootstrap">([\s\S]*?)<\/script>/);
assert.ok(match, "Development-only bootstrap script must exist");
const script = match[1];
assert.match(script, /new URLSearchParams\(location\.search\)\.get\("player_pass_preview"\) === "1"/);
assert.match(script, /import\("\.\/player-pass-startup\.js"\)/);
assert.match(script, /startArcadePlayerPass\(/);
assert.match(script, /redirectTo: location\.origin \+ location\.pathname \+ "\?player_pass_preview=1"/);
assert.ok(!/<script[^>]+src="player-pass-startup\.js"/.test(html), "Startup must not load by default");
assert.ok(!/service_role|PLAYER_PASS_PEPPER|TURNSTILE_SECRET/.test(script), "Bootstrap must not embed server secrets");
console.log("Player Pass opt-in Control Panel bootstrap safeguards passed.");
