#!/usr/bin/env node
// Regression: Player Pass state is restored from the server, not local storage.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("player-pass-ui.js", "utf8")
  .replace("export function mountPlayerPass", "function mountPlayerPass") +
  "\nthis.mountPlayerPass = mountPlayerPass;";
let authChanged, unsubscribed = false, session = true, role = { iscored_handle: "DON", is_admin: true };
const form = { hidden: false, elements: { code: { value: "" } }, addEventListener() {},
  querySelector() { return { disabled: false }; } };
const status = { textContent: "" };
const select = { add() {} };
const wrapper = { innerHTML: "", remove() {}, querySelector(q) {
  if (q === "form") return form;
  if (q === '[role="status"]') return status;
  if (q === "select") return select;
  throw Error("Unexpected selector " + q);
} };
const supabase = {
  auth: {
    getSession: async () => ({ data: { session: session ? { access_token: "test" } : null } }),
    onAuthStateChange: cb => { authChanged = cb; return { data: { subscription: {
      unsubscribe() { unsubscribed = true; },
    } } }; },
  },
  rpc: async name => {
    assert.equal(name, "arcade_my_player_pass_role");
    return { data: role ? [role] : [], error: null };
  },
};
const context = {
  document: { createElement: () => wrapper },
  Option: class { constructor(value) { this.value = value; } },
  queueMicrotask,
};
vm.runInNewContext(source, context);
const host = { append() {} };
const tick = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  const mounted = context.mountPlayerPass({
    host, supabase, handles: ["DON"], endpoint: "https://example.invalid",
    getTurnstileToken: async () => "test",
  });
  await tick();
  assert.equal(form.hidden, true, "Redeemed pass must hide activation");
  assert.match(status.textContent, /DON — PLAYER PASS ACTIVATED/);
  assert.match(status.textContent, /ADMINISTRATOR VERIFIED/);

  // Refresh: no new code required.
  authChanged("TOKEN_REFRESHED"); await tick();
  assert.equal(form.hidden, true);
  assert.match(status.textContent, /ADMINISTRATOR VERIFIED/);

  // Admin grant revoked while player device remains active.
  role = { iscored_handle: "DON", is_admin: false };
  authChanged("TOKEN_REFRESHED"); await tick();
  assert.match(status.textContent, /PLAYER PASS ACTIVATED/);
  assert.doesNotMatch(status.textContent, /ADMINISTRATOR VERIFIED/);

  // Sign out: never keep stale verified identity.
  session = false;
  authChanged("SIGNED_OUT"); await tick();
  assert.equal(form.hidden, false);
  assert.doesNotMatch(status.textContent, /PLAYER PASS ACTIVATED/);

  // Sign in again: server-backed identity is restored.
  session = true;
  role = { iscored_handle: "DON", is_admin: true };
  authChanged("SIGNED_IN"); await tick();
  assert.equal(form.hidden, true);
  assert.match(status.textContent, /ADMINISTRATOR VERIFIED/);

  // Server unavailable: fail closed, do not ask to reuse a redeemed code.
  supabase.rpc = async () => ({ data: null, error: new Error("offline") });
  authChanged("TOKEN_REFRESHED"); await tick();
  assert.equal(form.hidden, true);
  assert.match(status.textContent, /Unable to verify/);

  mounted.remove();
  assert.equal(unsubscribed, true);
  console.log("Player Pass restoration regression passed.");
})().catch(e => { console.error(e); process.exitCode = 1; });
