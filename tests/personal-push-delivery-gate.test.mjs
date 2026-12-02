import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../personal-push-delivery-gate.js", import.meta.url), "utf8");
const { eligiblePersonalSubscriptions, shouldSendPersonalEvent } =
  await import("data:text/javascript," + encodeURIComponent(source));
test("only active Player Pass devices can receive", () => {
  const devices = [
    {id:"a",player_id:"DON",auth_user_id:"auth1",revoked_at:null},
    {id:"b",player_id:"DON",auth_user_id:"auth2",revoked_at:"2026-12-01"},
    {id:"c",player_id:"POD",auth_user_id:"auth3",revoked_at:null},
    {id:"d",player_id:"DON",auth_user_id:null,revoked_at:null},
  ];
  const subscriptions = [
    {device_id:"a",subscription_id:"subscription-1",revoked_at:null},
    {device_id:"a",subscription_id:"subscription-1",revoked_at:null},
    {device_id:"b",subscription_id:"subscription-2",revoked_at:null},
    {device_id:"c",subscription_id:"subscription-3",revoked_at:null},
    {device_id:"d",subscription_id:"subscription-4",revoked_at:null},
    {device_id:"a",subscription_id:"subscription-5",revoked_at:"2026-12-01"},
  ];
  assert.deepEqual(eligiblePersonalSubscriptions("DON",devices,subscriptions),["subscription-1"]);
  assert.deepEqual(eligiblePersonalSubscriptions("POD",devices,subscriptions),["subscription-3"]);
});
test("no historical replay, no early sends", () => {
  const cutoff="2026-12-01T12:00:00Z";
  const event={status:"pending",kind:"achievement",recipient_player_id:"p",event_key:"award:1",occurred_at:"2026-12-01T12:01:00Z",due_at:"2026-12-01T12:02:00Z"};
  assert.equal(shouldSendPersonalEvent(event,cutoff),true);
  assert.equal(shouldSendPersonalEvent({...event,occurred_at:"2026-11-30T12:00:00Z"},cutoff),false);
  assert.equal(shouldSendPersonalEvent({...event,status:"sent"},cutoff),false);
  assert.equal(shouldSendPersonalEvent({...event,due_at:"2999-01-01T00:00:00Z"},cutoff),false);
});
