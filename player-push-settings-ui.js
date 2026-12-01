/* Review-only Player Control Panel notification settings.
 * NOT mounted by production. No change to existing OneSignal broadcasts.
 * Requires deployed authenticated preference endpoint and initialized rows.
 */
export function mountPlayerPushSettings({host,supabase,endpoint,enabled=false}={}){
 if(!enabled)return {refresh:async()=>false,destroy(){}};
 if(!host||!supabase?.auth||!endpoint)throw Error("Player notification settings unavailable");
 const panel=document.createElement("section");
 panel.className="arcade-player-push-settings";
 panel.innerHTML=`
 <style>
 .arcade-player-push-settings{margin:16px 0;padding:16px;border:1px solid #fe47c7;border-radius:14px;background:#120d24;color:#fff}
 .arcade-player-push-settings h3{color:#8cff7b;margin:0 0 10px}
 .arcade-player-push-settings label{display:flex;align-items:center;gap:12px;margin:12px 0;line-height:1.4}
 .arcade-player-push-settings input{accent-color:#8cff7b;width:21px;height:21px;flex:none}
 .arcade-player-push-settings button{padding:9px 13px;border:1px solid #6deeff;border-radius:8px;background:#291136;color:#fff;font-weight:700}
 .arcade-player-push-settings [role=status]{margin-top:10px;color:#6deeff;min-height:22px}
 </style>
 <h3>🔔 PERSONAL NOTIFICATION SETTINGS</h3>
 <p>Choose which personal arcade alerts you want. General arcade announcements are managed by the bell above.</p>
 <div class="arcade-push-switches" hidden>
 <label><input type="checkbox" data-kind="medal_trash_talk"> Trash Talk on my medals</label>
 <label><input type="checkbox" data-kind="medal_props"> Give Props summaries (about every 2 hours)</label>
 </div>
 <button type="button" class="arcade-push-refresh">↻ REFRESH SETTINGS</button>
 <div role="status" aria-live="polite"></div>`;
 const status=panel.querySelector('[role="status"]');
 const switches=panel.querySelector(".arcade-push-switches");
 const controls=[...panel.querySelectorAll('input[type="checkbox"]')];
 const refreshButton=panel.querySelector(".arcade-push-refresh");
 let disposed=false,generation=0,busy=false;
 host.append(panel);
 function lock(value){busy=value;for(const c of controls)c.disabled=value;refreshButton.disabled=value;}
 async function request(body){
   const {data,error}=await supabase.auth.getSession();
   if(error||!data?.session?.access_token)throw Error("Activate your Player Pass first.");
   const response=await fetch(endpoint.replace(/\/$/,"")+"/player-push-preferences",{
     method:"POST",headers:{"Content-Type":"application/json",
       Authorization:"Bearer "+data.session.access_token,apikey:supabase.supabaseKey},
     body:JSON.stringify(body)
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(response.status===409?"Preferences are not ready yet.":response.status===403?"An active Player Pass is required.":"Unable to load notification settings.");
   return result;
 }
 function apply(result){
   if(result?.initialized!==true){switches.hidden=true;status.textContent="Personal notification settings are not initialized yet.";return false;}
   if(typeof result.props_enabled!=="boolean"||typeof result.trash_talk_enabled!=="boolean")throw Error("Invalid preference response");
   for(const c of controls)c.checked=result[c.dataset.kind==="medal_props"?"props_enabled":"trash_talk_enabled"];
   switches.hidden=false;return true;
 }
 async function refresh(){
   const current=++generation;
   if(disposed||busy)return false;
   lock(true);switches.hidden=true;status.textContent="Checking your Player Pass settings…";
   try{
     const result=await request({action:"get"});
     if(disposed||current!==generation)return false;
     const ready=apply(result);
     if(ready)status.textContent="Your notification preferences are up to date.";
     return ready;
   }catch{
     if(!disposed&&current===generation){switches.hidden=true;status.textContent="Settings unavailable. No changes were made.";}
     return false;
   }finally{if(!disposed&&current===generation)lock(false);}
 }
 async function toggle(event){
   const control=event.currentTarget;
   if(busy||disposed)return;
   const desired=control.checked;
   lock(true);status.textContent="Saving your preference…";
   try{
     const result=await request({action:"set",kind:control.dataset.kind,enabled:desired});
     if(disposed)return;
     if(!apply(result))throw Error("Uninitialized");
     status.textContent="Preference saved.";
   }catch{
     if(!disposed){control.checked=!desired;status.textContent="Could not save. Your previous setting was restored.";}
   }finally{if(!disposed)lock(false);}
 }
 for(const c of controls)c.addEventListener("change",toggle);
 refreshButton.addEventListener("click",refresh);
 const onActivated=()=>{void refresh();};
 window.addEventListener("arcade-player-pass-activated",onActivated);
 const subscription=supabase.auth.onAuthStateChange?.(()=>{
   ++generation;switches.hidden=true;
   queueMicrotask(()=>{if(!disposed&&!busy)void refresh();});
 })?.data?.subscription;
 void refresh();
 return {refresh,destroy(){
   disposed=true;++generation;subscription?.unsubscribe();
   window.removeEventListener("arcade-player-pass-activated",onActivated);
   for(const c of controls)c.removeEventListener("change",toggle);
   refreshButton.removeEventListener("click",refresh);panel.remove();
 }};
}
