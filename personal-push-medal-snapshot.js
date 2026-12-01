/* Conservative adapter for GitHub-generated iScored medal alerts.
 * This is an incomplete snapshot (latest 100 alerts), NOT the full score
 * registry. Missing IDs must fail closed, never be guessed from game/points.
 * Call only after confirming medals.json came from the trusted update job.
 */
const cleanHandle = value => typeof value === "string" ? value.trim().toUpperCase() : "";
const validScoreId = value => {
  if (!/^[1-9][0-9]*$/.test(String(value ?? ""))) return null;
  const n=Number(value);
  return Number.isSafeInteger(n) ? n : null;
};
export function buildTrustedMedalScoreIndex(medals, {trustedSource=false}={}) {
  const index=new Map();
  if (!trustedSource || !medals || !Array.isArray(medals.alerts)) return index;
  const ambiguous=new Set();
  for (const item of medals.alerts) {
    const id=validScoreId(item?.id);
    const owner=cleanHandle(item?.player);
    const rank=Number(item?.rank);
    const medal=typeof item?.medal === "string" ? item.medal.toLowerCase() : "";
    if (!id || !/^[A-Z0-9 ]{1,24}$/.test(owner) ||
        ![1,2,3].includes(rank) ||
        !["gold","silver","bronze"].includes(medal)) continue;
    const previous=index.get(id);
    if (previous && (previous.ownerHandle!==owner || previous.rank!==rank ||
        previous.medal!==medal)) {
      ambiguous.add(id);
      index.delete(id);
    } else if (!ambiguous.has(id)) {
      index.set(id,{scoreId:id,ownerHandle:owner,rank,medal,verified:true,isMedal:true});
    }
  }
  for (const id of ambiguous) index.delete(id);
  return index;
}
export function resolveTrustedMedal(index, scoreId) {
  const id=validScoreId(scoreId);
  return id && index instanceof Map ? index.get(id) ?? null : null;
}
