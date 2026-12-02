import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../personal-push-approval-evidence.js",import.meta.url),"utf8");
const {validateApprovalEvidence,approvalEligible}=await import("data:text/javascript,"+encodeURIComponent(src));
const now="2026-12-01T20:00:00Z";
const evidence={
 feed:"G1LGAMESH/getAllScores",operatorVerified:true,pendingAbsent:true,
 approvedPresent:true,rejectedAbsent:true,completeFeedVerified:true,
 stableIdsVerified:true,medalRankingVerified:true,regressionCheckConfigured:true,
 verifiedAt:"2026-12-01T19:00:00Z",evidenceReference:"private/review-20261201"
};
test("caller assertion alone never establishes approval",()=>{
 assert.equal(approvalEligible({evidence:{approvalSemanticsConfirmed:true},nowIso:now,feedHealthy:true}).ok,false);
});
test("all moderation and feed checks are mandatory",()=>{
 for(const key of ["operatorVerified","pendingAbsent","approvedPresent","rejectedAbsent",
 "completeFeedVerified","stableIdsVerified","medalRankingVerified","regressionCheckConfigured"]){
  assert.equal(validateApprovalEvidence({...evidence,[key]:false},now).ok,false,key);
 }
});
test("invalid source, missing evidence, future timestamps fail closed",()=>{
 assert.equal(validateApprovalEvidence({...evidence,feed:"other"},now).ok,false);
 assert.equal(validateApprovalEvidence({...evidence,evidenceReference:""},now).ok,false);
 assert.equal(validateApprovalEvidence({...evidence,verifiedAt:"2027-01-01T00:00:00Z"},now).ok,false);
});
test("recorded evidence is still insufficient if live feed unhealthy",()=>{
 assert.equal(approvalEligible({evidence,nowIso:now,feedHealthy:false}).ok,false);
 assert.equal(approvalEligible({evidence,nowIso:now,feedHealthy:true}).ok,true);
});
