/* Production-only public configuration; NOT an Edge Function secret. */
import { mountArcadePlayerPass } from "./player-pass-integration.js";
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
  // This is a PUBLIC site key, not the server-side secret. Must be configured
  // for the production GitHub Pages hostname and verified before activation.
  const siteKey = window.BIG_DADDYS_PLAYER_PASS_TURNSTILE_SITE_KEY;
  if (!siteKey || typeof siteKey !== "string")
    throw Error("Production Turnstile public site key not configured");
  if (typeof window.turnstile?.render !== "function")
    throw Error("Turnstile script not loaded");
  const response = await fetch(BASE + "legends.json", {cache:"no-store"});
  if (!response.ok) throw Error("Unable to load verified player directory");
  const handles = handlesFromLegends(await response.json());
  const supabase = createClient(URL, KEY, {
    auth: { detectSessionInUrl:true, persistSession:true, autoRefreshToken:true,
      storageKey:"big-daddys-production-player-pass-session" },
  });
  return mountArcadePlayerPass({
    supabase, handles, endpoint: URL + "/functions/v1",
    turnstileSiteKey: siteKey, redirectTo: BASE,
  });
}
