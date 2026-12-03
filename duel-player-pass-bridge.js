/* Duel Mode bridge for the existing Player Pass bootstrap.
 * NOT auto-loaded. Call mountVerifiedPlayerPassDuels({mount,supabase})
 * from the SAME startup closure that creates the production Supabase client.
 * Requires deployed Duel RPCs before activation. No new login or pass codes.
 */
import { createDuelTestExperience } from "./duel-test-experience.js";

export function mountVerifiedPlayerPassDuels({mount,supabase,windowRef=window,documentRef=document,soundEnabled=()=>true}={}){
 if(!mount?.append || !supabase?.auth?.getUser || !supabase?.rpc)
  throw new TypeError("Existing Player Pass Supabase client and mount required");
 const experience=createDuelTestExperience({mount,supabase,windowRef,documentRef,soundEnabled});
 let destroyed=false;
 // The normal Player Pass lifecycle dispatches these same events.
 // Do not use event.detail or the public window identity cache as proof.
 const onActivated=()=>{if(!destroyed)void experience.activate();};
 const onRevoked=()=>{if(!destroyed)experience.deactivate();};
 windowRef.addEventListener("arcade-player-pass-activated",onActivated);
 windowRef.addEventListener("arcade-player-pass-verification-started",onRevoked);
 // Restored sessions may predate the listener; verify with auth.getUser and
 // the server-side role RPC rather than trusting cached browser data.
 void experience.activate();
 return {
  element:experience.element,
  refresh:()=>experience.refresh(),
  destroy(){
   if(destroyed)return;
   destroyed=true;
   windowRef.removeEventListener("arcade-player-pass-activated",onActivated);
   windowRef.removeEventListener("arcade-player-pass-verification-started",onRevoked);
   experience.destroy();
  },
 };
}
