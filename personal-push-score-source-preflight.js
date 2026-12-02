/* Server-only preflight for a full iScored getAllScores response.
 * Pure validation; caller must independently authenticate HTTPS origin and
 * confirm iScored approval semantics before enabling personal push.
 */
export function validateCurrentScoreSource({
  payload, fetchedAt, now, expectedOrigin="https://www.iscored.info",
  sourceUrl, approvalSemanticsConfirmed=false, maxAgeMs=15*60*1000
}={}){
  const fail=reason=>({ok:false,reason});
  if(!approvalSemanticsConfirmed)return fail("approval-semantics-unconfirmed");
  let url;
  try{url=new URL(sourceUrl)}catch{return fail("invalid-source-url")}
  if(url.protocol!=="https:"||url.origin.toLowerCase()!==expectedOrigin.toLowerCase()||
     url.pathname!=="/api/G1LGAMESH/getAllScores"||url.search||url.hash)
    return fail("untrusted-source-url");
  const t=Date.parse(fetchedAt),n=Date.parse(now);
  if(!Number.isFinite(t)||!Number.isFinite(n)||!Number.isSafeInteger(maxAgeMs)||
     maxAgeMs<=0||t>n||n-t>maxAgeMs)return fail("stale-or-invalid-fetch");
  if(!payload||!Array.isArray(payload.scores)||payload.scores.length===0)
    return fail("missing-or-empty-scores");
  const ids=new Set();
  for(const row of payload.scores){
    if(!row||!/^[1-9][0-9]*$/.test(String(row.id??""))||
       !Number.isSafeInteger(Number(row.id))||ids.has(String(row.id))||
       row.game===undefined||row.game===null||
       typeof row.gameName!=="string"||!row.gameName.trim()||
       typeof row.name!=="string"||!/^[A-Z0-9 ]{1,24}$/.test(row.name.trim().toUpperCase())||
       typeof row.score==="boolean"||!/^[0-9]+$/.test(String(row.score??""))||
       !Number.isSafeInteger(Number(row.score)))
      return fail("invalid-or-duplicate-score-row");
    ids.add(String(row.id));
  }
  return {ok:true,reason:"verified-structure-and-freshness",scoreCount:ids.size};
}
