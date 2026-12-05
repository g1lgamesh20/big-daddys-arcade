/* Server-only proof verification. Never log provider response or token hashes. */
export async function tokenDigest(token) {
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export const validUUID=v=>typeof v==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const validDigest=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
export async function matchesSubscriptionProof(provider, appId, userId, subId, proof) {
 if(!validUUID(userId)||!validUUID(subId)||!validDigest(proof)||provider?.identity?.onesignal_id!==userId||!Array.isArray(provider.subscriptions))return false;
 const rows=provider.subscriptions.filter(s=>s?.id===subId&&s.app_id===appId&&s.enabled===true&&
  /^(ChromePush|FirefoxPush|SafariPush|EdgePush|OperaPush|WebPush)$/i.test(s.type||"")&&typeof s.token==="string"&&s.token.length>=32);
 if(rows.length!==1)return false;
 const expected=await tokenDigest(rows[0].token);
 let mismatch=0;for(let i=0;i<64;i++)mismatch|=expected.charCodeAt(i)^proof.charCodeAt(i);
 return mismatch===0;
}
