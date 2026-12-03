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
 // The experience already subscribes to Player Pass lifecycle events.
 // Verify a restored session directly rather than trusting browser identity.
 void experience.activate();
 return {
  element:experience.element,
  refresh:()=>experience.refresh(),
  destroy(){
   experience.destroy();
  },
 };
}
