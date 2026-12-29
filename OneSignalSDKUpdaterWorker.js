
// A push received by the OneSignal worker wakes the foreground trophy checker.
 // Do not read/forward notification contents or change provider delivery/click handling.
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const root='/big-daddys-arcade/';
  for(const client of windows){
   const url=new URL(client.url);
   if(url.origin===self.location.origin&&[root,root+'index.html'].includes(url.pathname)&&client.visibilityState!=='hidden'){
    try{client.postMessage({type:'arcade-notification-received'});}catch{}
   }
  }
 })().catch(()=>{}));
});
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
