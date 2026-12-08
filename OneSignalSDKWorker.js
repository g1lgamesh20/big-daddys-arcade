// Supplement OneSignal's normal click handling; do not intercept its cold-start or analytics.
self.addEventListener('notificationclick',event=>{
 const notice=event.notification?.data;
 const button=notice?.actionButtons?.find(b=>b.actionId===event.action);
 const raw=button?.launchURL||notice?.launchURL;
 if(typeof raw!=='string')return;
 let url;try{url=new URL(raw,self.location.origin);}catch{return;}
 const root='/big-daddys-arcade/';
 if(url.origin!==self.location.origin||![root,root+'index.html',root+'duel.html'].includes(url.pathname))return;
 if(!url.hash&&!url.search)return;
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const arcade=windows.filter(c=>{const u=new URL(c.url);return u.origin===url.origin&&[root,root+'index.html',root+'duel.html'].includes(u.pathname);});
  const client=arcade.find(c=>c.url===url.href)||arcade.find(c=>c.focused)||arcade[0];
  if(client)client.postMessage({type:'arcade-notification-click',click:{result:{url:url.href},notification:{notificationId:notice.notificationId}}});
 })().catch(()=>{}));
});
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
