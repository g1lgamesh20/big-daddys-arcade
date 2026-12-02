/* REVIEW ONLY: independent iScored approval evidence gate.
 * A caller's approvalSemanticsConfirmed boolean is never sufficient.
 * Only a server-side, operator-recorded evidence record can pass this gate.
 * No network, database writes or notification delivery.
 */
const iso=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&/(Z|[+-]\d{2}:\d{2})$/.test(x);
export function validateApprovalEvidence(e,nowIso){
 const fail=reason=>({ok:false,reason});
 if(!e||typeof e!=="object"||!iso(nowIso))return fail("missing-evidence");
 if(e.feed!=="G1LGAMESH/getAllScores")return fail("wrong-feed");
 if(e.operatorVerified!==true||e.pendingAbsent!==true||
    e.approvedPresent!==true||e.rejectedAbsent!==true)
  return fail("moderation-transitions-unverified");
 if(e.completeFeedVerified!==true||e.stableIdsVerified!==true||
    e.medalRankingVerified!==true||e.regressionCheckConfigured!==true)
  return fail("feed-integrity-unverified");
 if(!iso(e.verifiedAt)||Date.parse(e.verifiedAt)>Date.parse(nowIso))
  return fail("invalid-verification-time");
 if(typeof e.evidenceReference!=="string"||!/^[A-Za-z0-9][A-Za-z0-9/_-]{7,159}$/.test(e.evidenceReference))
  return fail("missing-private-evidence-reference");
 return {ok:true,reason:"operator-evidence-complete"};
}
export function approvalEligible({evidence,nowIso,feedHealthy=false}={}){
 const check=validateApprovalEvidence(evidence,nowIso);
 if(!check.ok)return check;
 if(feedHealthy!==true)return {ok:false,reason:"live-feed-not-healthy"};
 return {ok:true,reason:"verified-source"};
}
