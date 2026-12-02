#!/usr/bin/env node
/* Draft-only, read-only committed award notification preview.
 * No DB, OneSignal, network, or client identity input.
 */
import {readFileSync} from "node:fs";
const cutoff=process.env.PERSONAL_PUSH_ACTIVATED_AT;
if(!cutoff) {
  console.log("Personal achievement preview OFF: activation cutoff not configured");
  process.exit(0);
}
const source=readFileSync(new URL("../personal-push-outbox-adapter.js",import.meta.url),"utf8");
const {planCommittedVerifiedLedgerAchievements}=await import(
  "data:text/javascript,"+encodeURIComponent(source)
);
const ledger=JSON.parse(readFileSync(new URL("../verified-challenge-awards.json",import.meta.url),"utf8"));
const events=planCommittedVerifiedLedgerAchievements({ledger,cutoff});
const byKind={};
for(const event of events)byKind[event.kind]=(byKind[event.kind]||0)+1;
console.log(JSON.stringify({
  mode:"read-only",eligible:events.length,kinds:byKind,
  sends:0,queueWrites:0
}));
