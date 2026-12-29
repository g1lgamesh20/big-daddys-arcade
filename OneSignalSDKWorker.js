// Preserve OneSignal's native click and analytics; supplement warm PWA routing.
importScripts("./notification-target.js?v=warm-resume-20261222");
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('notificationclick',event=>{
 const notice=event.notification?.data;
 const url=self.arcadeNotificationTarget.resolve(notice,self.location.origin,event.action);
 if(!url)return;
 const root='/big-daddys-arcade/';
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const arcade=windows.filter(c=>{const u=new URL(c.url);return u.origin===url.origin&&[root,root+'index.html',root+'duel.html'].includes(u.pathname);});
  const client=arcade.find(c=>c.url===url.href)||arcade.find(c=>c.focused)||arcade[0];
  if(!client)return; // normal OneSignal cold start remains responsible
  const message={type:'arcade-notification-click',click:{result:{url:url.href},notification:{notificationId:notice?.notificationId||notice?.id}}};
  // Native navigation also works when the page is suspended and cannot process a message.
  // Avoid a second reload when the exact destination already exists.
  if(client.url!==url.href&&typeof client.navigate==='function'){
   try{const navigated=await client.navigate(url.href);if(navigated){await navigated.focus().catch(()=>{});return;}}catch{}
  }
  // Resume first: Safari may suspend the open PWA and not process a message until focused.
  let active=client;
  try{active=await client.focus()||client;}catch{}
  active.postMessage(message);
 })().catch(()=>{}));
});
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
