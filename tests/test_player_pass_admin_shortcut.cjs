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
let expiry = Math.floor(Date.now()/1000) + 3600;
const supabase = {
  auth: {
    getSession: async()=>({data:{session:signedIn?{access_token:"test-token",expires_at:expiry,user:{id:userId}}:null}}),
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
  // Expired tokens must never expose a privileged shortcut, even if role RPC says DON.
  expiry = Math.floor(Date.now()/1000) - 60;
  await control.refresh();
  assert.equal(button.hidden,true,"Expired token must deny DON shortcut");
  expiry = Math.floor(Date.now()/1000) + 3600;
  await control.refresh();
  assert.equal(button.hidden,false,"Fresh session can restore verified DON shortcut");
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
  // An auth-state event must conceal the room synchronously, before async refresh.
  const originalAuthChange = supabase.auth.onAuthStateChange;
  let authListener;
  supabase.auth.onAuthStateChange = fn => {
    authListener = fn;
    return {data:{subscription:{unsubscribe(){}}}};
  };
  signedIn = true;
  role = {iscored_handle:"DON",is_admin:true};
  const authControl = await ctx.install({supabase,controlPanel:panel,refreshOnAuthChange:true});
  const authButton = panel.children[1];
  await authControl.refresh();
  assert.equal(authButton.hidden,false,"Authorized session initially visible");
  authListener("SIGNED_OUT",null);
  assert.equal(authButton.hidden,true,"Auth event must conceal immediately");
  authControl.destroy();
  supabase.auth.onAuthStateChange = originalAuthChange;
  // Session/user mismatch must fail closed even with a DON role.
  const originalGetUser = supabase.auth.getUser;
  signedIn = true;
  role = {iscored_handle:"DON",is_admin:true};
  supabase.auth.getUser = async () => ({data:{user:{id:"other-user"}}});
  await control.refresh();
  assert.equal(button.hidden,true,"Mismatched session and user must not reveal shortcut");
  supabase.auth.getUser = originalGetUser;
  // RPC failures must fail closed.
  const originalRpc = supabase.rpc;
  supabase.rpc = async () => ({data:null,error:new Error("Role lookup unavailable")});
  await control.refresh();
  assert.equal(button.hidden,true,"Role RPC failure must not reveal shortcut");
  supabase.rpc = originalRpc;
  // Expired/missing session must fail closed.
  signedIn = false;
  await control.refresh();
  assert.equal(button.hidden,true,"Missing session must hide shortcut");
  // A superseded pending check must not reveal the room after sign-out.
  let resolveSession;
  const originalGetSession = supabase.auth.getSession;
  supabase.auth.getSession = () => new Promise(resolve => { resolveSession = resolve; });
  signedIn = true; role = {iscored_handle:"DON",is_admin:true};
  const stale = control.refresh();
  supabase.auth.getSession = originalGetSession;
  signedIn = false;
  await control.refresh();
  resolveSession({data:{session:{access_token:"stale-token",expires_at:expiry,user:{id:userId}}}});
  await stale;
  assert.equal(button.hidden,true,"Superseded auth response must not reveal shortcut");
  assert.equal(room.hidden,true,"Superseded auth response must not reopen room");
  // An in-flight click must not reopen the room after a later sign-out.
  signedIn = true;
  role = {iscored_handle:"DON",is_admin:true};
  await control.refresh();
  let releaseClick;
  supabase.auth.getSession = () => new Promise(resolve => { releaseClick = resolve; });
  const pendingClick = button.handlers.click();
  supabase.auth.getSession = originalGetSession;
  signedIn = false;
  await control.refresh();
  releaseClick({data:{session:{access_token:"old-token",expires_at:expiry,user:{id:userId}}}});
  await pendingClick;
  assert.equal(room.hidden,true,"Late click authorization must not reopen after sign-out");
  assert.equal(button.hidden,true,"Late click authorization must not show shortcut");
  control.destroy();
  assert.equal(button.isConnected,false);
  console.log("Player Pass DON-only Control Room access regression passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
