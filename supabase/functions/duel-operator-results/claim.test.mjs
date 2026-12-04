import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const src=readFileSync(new URL("./index.ts",import.meta.url),"utf8");

test("atomic push claim precedes OneSignal request",()=>{
 const claim=src.indexOf('.update({push_claimed_at:claimedAt})');
 const send=src.indexOf('fetch("https://api.onesignal.com/notifications"');
 assert.ok(claim>0 && send>claim);
 assert.ok(src.includes('.is("push_claimed_at",null).is("push_delivered_at",null)'));
 assert.ok(src.includes('if(!claim)return reply(200,{ok:true,finalized:true,push:"already-claimed"})'));
});
test("provider ambiguity retains claim and idempotency key",()=>{
 assert.ok(src.includes('delivery-unknown-claim-held'));
 assert.ok(src.includes("idempotency_key:await stableUuid(eventKey)"));
 assert.ok(!src.includes('update({push_claimed_at:null})'));
});
