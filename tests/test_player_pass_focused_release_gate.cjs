#!/usr/bin/env node
// Focused release staging is inert until the operator explicitly approves activation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html","utf8");
assert.ok(!html.includes("player-pass-startup.js"), "Player Pass must not be activated in this staging PR");
assert.ok(!html.includes("player-pass-integration.js"), "Player Pass integration must not load directly");
assert.ok(!html.includes("arcade-admin-room-shortcut"), "DON-only shortcut must not be injected without auth");
assert.ok(html.includes('id="arcade-secret-robot"'), "Existing robot element must be preserved for later gated rollout");
assert.ok(html.includes('id="arcade-developer-template"'), "Existing Developer Room template must be preserved");
console.log("Focused release remains inert; existing arcade UI preserved.");
