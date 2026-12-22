/* Shared local notification target parser; no external destinations. */
(function(root){
 const base='/big-daddys-arcade/';
 function target(raw,origin){
  if(typeof raw!=='string'||!raw.trim())return null;
  let u;try{u=new URL(raw,origin+base);}catch{return null;}
  if(u.origin!==origin)return null;
  const home=[base,base+'index.html'].includes(u.pathname);
  const duel=u.pathname===base+'duel.html'&&/^\?(?:challenge|result)=[0-9a-f-]{36}(?:&|$)/i.test(u.search);
  return duel||(home&&/^#(?:achievements|duel|medals|thursday|daily|monthly|news|community|legends-inbox)(?:[?]|$)/.test(u.hash))?u:null;
 }
 function resolve(payload,origin,action){
  action=action||payload?.result?.actionId||payload?.actionId;
  const seen=new Set(),queue=[payload];
  while(queue.length&&seen.size<24){
   const n=queue.shift();if(!n||typeof n!=='object'||seen.has(n))continue;seen.add(n);
   const button=action&&Array.isArray(n.actionButtons)?n.actionButtons.find(b=>(b.actionId||b.id)===action):null;
   for(const raw of [button?.launchURL,button?.url,n.launchURL,n.launchUrl,n.url,n.u,n.web_url]){const u=target(raw,origin);if(u)return u;}
   for(const key of ['result','notification','data','additionalData','custom','payload','onesignalData','os_data','notificationData']){
    let value=n[key];if(typeof value==='string'&&value.length<16000){try{value=JSON.parse(value)}catch{continue;}}if(value&&typeof value==='object')queue.push(value);
   }
  }
  return null;
 }
 root.arcadeNotificationTarget={target,resolve};
})(globalThis);
