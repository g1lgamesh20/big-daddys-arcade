#!/usr/bin/env node
// Offline, fail-closed regression for DON-only Developer Control Room access.
// No network, live sign-in, code redemption, or production changes.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
let src = fs.readFileSync("player-pass-admin-shortcut.js", "utf8")
  .replace("export async function installAdminControlRoomShortcut", "async function installAdminControlRoomShortcut");
src += "\nthis.install = installAdminControlRoomShortcut;";
function element(id) {
  return {
    id, hidden: true, isConnected: true, open: false, children: [], style: {
      display: "", setProperty(name,value) { this[name] = value; },
    },
    append(child) { this.children.push(child); },
    querySelector(selector) { return this.children.find(c => "#"+c.id === selector) || null; },
    addEventListener(type, fn) { this.handlers ||= {}; this.handlers[type] = fn; },
    remove() { this.isConnected = false; },
    scrollIntoView() {},
  };
}
const template = {content: element("arcade-developer-control-inner")};
const room = element("arcade-developer-control");
const panel = element("panel");
const document = {
  getElementById(id) {
    if (id === "arcade-developer-template") return template;
    if (id === "arcade-developer-control") return room;
    if (id === "arcade-developer-control-inner") return room.children.find(x => x.id === id) || null;
    return null;
  },
  createElement: element,
};
const ctx = {document, queueMicrotask};
vm.runInNewContext(src,ctx,{filename:"player-pass-admin-shortcut.js"});
let role = null, signedIn = false, userId = "user-1", rpcCount = 0;
const supabase = {
  auth: {
    getSession: async()=>({data:{session:signedIn?{access_token:"test-token",user:{id:userId}}:null}}),
    getUser: async()=>({data:{user:signedIn?{id:userId}:null}}),
  },
  rpc: async(name)=>{ assert.equal(name,"arcade_my_player_pass_role"); rpcCount++; return {data:role}; },
};
(async()=>{
  const control = await ctx.install({supabase,controlPanel:panel,refreshOnAuthChange:false});
  const button = panel.children[0];
  assert.equal(button.hidden,true,"Signed-out visitor must not see shortcut");
  signedIn = true;
  role = {iscored_handle:"VJG",is_admin:true};
  await control.refresh();
  assert.equal(button.hidden,true,"Another player must not receive DON shortcut");
  role = {iscored_handle:"DON",is_admin:false};
  await control.refresh();
  assert.equal(button.hidden,true,"DON initials alone cannot grant access");
  role = {iscored_handle:"DON",is_admin:true};
  await control.refresh();
  assert.equal(button.hidden,false,"Verified DON must see shortcut");
  const before = rpcCount;
  await button.handlers.click();
  assert.ok(rpcCount>before,"Click must recheck server role");
  assert.equal(room.hidden,false,"Verified DON can open room");
  role = {iscored_handle:"DON",is_admin:false};
  await control.refresh();
  assert.equal(button.hidden,true,"Revocation hides shortcut");
  assert.equal(room.hidden,true,"Revocation closes room");
  await button.handlers.click();
  assert.equal(room.hidden,true,"Revoked admin cannot reopen room");
  // A superseded pending check must not reveal the room after sign-out.\n  let resolveSession;\n  const originalGetSession = supabase.auth.getSession;\n  supabase.auth.getSession = () => new Promise(resolve => { resolveSession = resolve; });\n  signedIn = true; role = {iscored_handle:"DON",is_admin:true};\n  const stale = control.refresh();\n  supabase.auth.getSession = originalGetSession;\n  signedIn = false;\n  await control.refresh();\n  resolveSession({data:{session:{access_token:"stale-token",user:{id:userId}}}});\n  await stale;\n  assert.equal(button.hidden,true,"Superseded auth response must not reveal shortcut");\n  assert.equal(room.hidden,true,"Superseded auth response must not reopen room");\n  control.destroy();
  assert.equal(button.isConnected,false);
  console.log("Player Pass DON-only Control Room access regression passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
