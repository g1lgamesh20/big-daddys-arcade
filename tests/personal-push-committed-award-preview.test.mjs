import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
const script=new URL("../tools/personal_push_committed_award_preview.mjs",import.meta.url);
function run(cutoff) {
  const env={...process.env};
  delete env.PERSONAL_PUSH_ACTIVATED_AT;
  if(cutoff!==undefined)env.PERSONAL_PUSH_ACTIVATED_AT=cutoff;
  return spawnSync(process.execPath,[script.pathname],{env,encoding:"utf8",timeout:10000});
}
test("committed trophy preview is OFF without an activation cutoff",()=>{
  const r=run();
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/preview OFF/);
  assert.doesNotMatch(r.stdout,/recipient_handle|ONESIGNAL_REST_API_KEY/);
});
test("committed trophy preview with future cutoff reports zero, never sends",()=>{
  const r=run("2099-01-01T00:00:00Z");
  assert.equal(r.status,0,r.stderr);
  const data=JSON.parse(r.stdout);
  assert.equal(data.mode,"read-only");
  assert.equal(data.eligible,0);
  assert.equal(data.sends,0);
  assert.equal(data.queueWrites,0);
  assert.doesNotMatch(r.stdout,/recipient_handle|ONESIGNAL_REST_API_KEY/);
});
test("invalid cutoff fails closed without any provider calls",()=>{
  const r=run("invalid");
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/cutoff/i);
});
