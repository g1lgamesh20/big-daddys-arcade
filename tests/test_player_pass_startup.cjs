#!/usr/bin/env node
// Offline startup wiring regression: no network, production, or Supabase calls.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
let source = fs.readFileSync("player-pass-startup.js", "utf8");
source = source.replace(/^import .*;\s*$/gm, "")
  .replace(/export function handlesFromLegends/, "function handlesFromLegends")
  .replace(/export async function startArcadePlayerPass/, "async function startArcadePlayerPass");
source += "\nthis.startArcadePlayerPass=startArcadePlayerPass;this.handlesFromLegends=handlesFromLegends;";
let mounted = [], clients = [], fetched = [];
const ctx = {
  window: { turnstile: { render() {} } },
  mountArcadePlayerPass: async opts => {
    mounted.push(opts);
    return { refresh() {}, destroy() {} };
  },
  fetch: async url => {
    fetched.push(url);
    return { ok: true, json: async () => ({ standings: [{player:"DON"}, {player:"VJG"}] }) };
  },
};
vm.runInNewContext(source, ctx, { filename: "player-pass-startup.js" });
const plain = value => JSON.parse(JSON.stringify(value));
(async () => {
  assert.deepEqual(plain(ctx.handlesFromLegends({standings:[
    {player:"don"}, {player:" DON "}, {player:"VJG"}, {player:"bad!"}, {player:""}, {},
  ]})), ["DON","VJG"]);
  assert.throws(() => ctx.handlesFromLegends({standings:null}), /directory unavailable/);
  assert.throws(() => ctx.handlesFromLegends({standings:[]}), /directory is empty/);
  await assert.rejects(ctx.startArcadePlayerPass(), /client factory required/);
  const factory = (url,key,opts) => {
    clients.push({url,key,opts});
    return {auth:{}, supabaseKey:key};
  };
  ctx.window.turnstile = {};
  await assert.rejects(ctx.startArcadePlayerPass({createClient:factory}), /Turnstile script/);
  assert.equal(clients.length, 0, "Missing Turnstile must not start auth");
  ctx.window.turnstile = {render() {}};
  await assert.rejects(ctx.startArcadePlayerPass({
    createClient:factory, fetchJson:async()=>({standings:[]}),
  }), /directory is empty/);
  assert.equal(clients.length, 0, "Invalid directory must not start auth");
  const started = await ctx.startArcadePlayerPass({createClient:factory});
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0], "https://g1lgamesh20.github.io/big-daddys-arcade/legends.json");
  assert.equal(clients.length, 1);
  assert.equal(clients[0].url, "https://jrqzwlowxofnyqpmjgkg.supabase.co");
  assert.match(clients[0].key, /^sb_publishable_/);
  assert.equal(clients[0].opts.auth.persistSession, true);
  assert.equal(mounted.length, 1);
  assert.deepEqual(plain(mounted[0].handles), ["DON","VJG"]);
  assert.equal(mounted[0].endpoint, clients[0].url + "/functions/v1");
  assert.equal(mounted[0].turnstileSiteKey, "0x4AAAAAAF7pNMnGbksEUOCw");
  assert.equal(mounted[0].supabase, started.supabase);
  assert.equal(typeof started.destroy, "function");
  console.log("Player Pass startup wiring regression passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
