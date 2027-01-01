/* Production-only public configuration; NOT an Edge Function secret. */
import {mountDailyRetroTrivia} from "./daily-retro-trivia.js?v=attract-legends-20261230";
import {mountDuelSlogans} from './duel-slogan-settings.js?v=20261208';
import {mountDuelHomeReminder} from "./duel-home-reminder.js?v=label-cleanup-20261207";
import { mountArcadePlayerPass } from "./player-pass-integration.js?v=unfashionably-late-20261230";
import { startAutomaticPlayerPushBinding } from "./player-push-auto-bind.js?v=verified-device-proof-20261205";
import {mountArcadeMoments} from './epic-moments.js?v=moment-photo-replies-20270101';
const URL = "https://jrqzwlowxofnyqpmjgkg.supabase.co";
const KEY = "sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi";
const BASE = "https://g1lgamesh20.github.io/big-daddys-arcade/";
export function handlesFromLegends(legends) {
  if (!Array.isArray(legends?.standings)) throw Error("Verified player directory unavailable");
  const handles = [...new Set(legends.standings.map(row =>
    typeof row?.player === "string" ? row.player.trim().toUpperCase() : ""
  ).filter(x => /^[A-Z0-9 ]{1,24}$/.test(x)))].sort();
  if (!handles.length) throw Error("Verified player directory empty");
  return handles;
}
export async function startArcadePlayerPass({ createClient } = {}) {
  if (typeof createClient !== "function") throw Error("Supabase client factory required");
  const supabase = createClient(URL, KEY, {
    auth: { detectSessionInUrl:true, persistSession:true, autoRefreshToken:true,
      storageKey:"big-daddys-production-player-pass-session" },
  });
  mountArcadeMoments({supabase});
  if(window.arcadeMountFightClubAuth)window.arcadeMountFightClubAuth(supabase);
  else window.addEventListener('arcade-fight-club-ready',()=>window.arcadeMountFightClubAuth(supabase),{once:true});
  mountDailyRetroTrivia({supabase});
  mountDuelHomeReminder({supabase});
  mountDuelSlogans({supabase});
  // This is a PUBLIC site key, not the server-side secret. Must be configured
  // for the production GitHub Pages hostname and verified before activation.
  const siteKey = "0x4AAAAAAF7pNMnGbksEUOCw";
  if (!siteKey || typeof siteKey !== "string")
    throw Error("Production Turnstile public site key not configured");
  // Cloudflare loads asynchronously in the existing arcade page. Wait briefly
  // instead of failing whenever the preview module wins the loading race.
  const deadline = Date.now() + 8000;
  while (typeof window.turnstile?.render !== "function" && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (typeof window.turnstile?.render !== "function")
    throw Error("Turnstile script not loaded");
  const response = await fetch(BASE + "legends.json", {cache:"no-store"});
  if (!response.ok) throw Error("Unable to load verified player directory");
  const handles = handlesFromLegends(await response.json());
  // Only the existing Player Pass session is used. Never accept a caller-provided player handle.
  window.arcadeFetchInboxReactions=async scoreIds=>{
    const {data,error}=await supabase.functions.invoke("player-inbox-reactions",{body:{score_ids:scoreIds}});
    if(error||data?.ok!==true)throw Error("Personal reaction details unavailable");
    return data;
  };
  // Personal awards are returned only for the caller's active verified Player Pass.
  let privateAwardGeneration=0;
  window.arcadeFetchPrivateAwards=async player=>{
    const generation=privateAwardGeneration;
    const {data:role,error:roleError}=await supabase.rpc("arcade_my_player_pass_role");
    const identity=Array.isArray(role)?role[0]:role;
    if(roleError||identity?.iscored_handle!==player)return [];
    const {data,error}=await supabase.functions.invoke("player-private-awards",{body:{}});
    if(error||data?.ok!==true||data.player!==player||!Array.isArray(data.awards)||generation!==privateAwardGeneration)return [];
    const {data:current,error:currentError}=await supabase.rpc("arcade_my_player_pass_role");
    const currentIdentity=Array.isArray(current)?current[0]:current;
    return !currentError&&currentIdentity?.iscored_handle===player&&generation===privateAwardGeneration?data.awards:[];
  };
  supabase.auth.onAuthStateChange(()=>{
    ++privateAwardGeneration;
    document.querySelectorAll("[data-private-award-entry]").forEach(el=>el.remove());
    document.querySelectorAll("[data-public-award-header]").forEach(el=>{el.textContent=el.dataset.publicAwardHeader;delete el.dataset.publicAwardHeader;});
    document.querySelectorAll("[data-public-award-empty]").forEach(el=>el.hidden=false);
  });
  const mounted = await mountArcadePlayerPass({
    supabase, handles, endpoint: URL + "/functions/v1",
    turnstileSiteKey: siteKey,
    // Preserve the preview gate across GitHub OAuth redirects so Supabase can
    // process the returned session on the same page that initialized auth.
    redirectTo: new URLSearchParams(location.search).get("player_pass_preview") === "1"
      ? BASE + "?player_pass_preview=1" : BASE,
  });
  // The server verifies an active Player Pass and possession of the opted-in device token.
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async (oneSignal) => {
    const binder = startAutomaticPlayerPushBinding({
      supabase, oneSignal, endpoint: URL + "/functions/v1", enabled: true,
    });
    window.addEventListener("pagehide", event => {if(!event.persisted)binder.destroy();});
  });
  return mounted;
}
