/* Player Pass startup wiring — DEVELOPMENT ONLY.
 * Deliberately NOT referenced by index.html. This module contains public
 * client configuration only; no service-role key or Turnstile secret.
 * Caller must load the Cloudflare Turnstile script before invoking start().
 */
import { mountArcadePlayerPass } from "./player-pass-integration.js";

const SUPABASE_URL = "https://jrqzwlowxofnyqpmjgkg.supabase.co";
const SUPABASE_PUBLIC_KEY = "sb_publishable_AYOK3FB6Kw0Oun_Sugq1wQ_brAZ3VRi";
const TURNSTILE_SITE_KEY = "0x4AAAAAAF7pNMnGbksEUOCw";
const ARCADE_BASE = "https://g1lgamesh20.github.io/big-daddys-arcade/";
const FUNCTION_ENDPOINT = SUPABASE_URL + "/functions/v1";

export function handlesFromLegends(legends) {
  if (!Array.isArray(legends?.standings)) throw new Error("Verified player directory unavailable");
  const handles = [...new Set(legends.standings
    .map(row => typeof row?.player === "string" ? row.player.trim().toUpperCase() : "")
    .filter(value => /^[A-Z0-9 ]{1,24}$/.test(value)))].sort();
  if (!handles.length) throw new Error("Verified player directory is empty");
  return handles;
}

export async function startArcadePlayerPass({
  createClient,
  fetchJson = async url => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Unable to load player directory");
    return response.json();
  },
  redirectTo = ARCADE_BASE,
} = {}) {
  if (typeof createClient !== "function") throw new Error("Supabase client factory required");
  if (typeof window.turnstile?.render !== "function") {
    throw new Error("Cloudflare Turnstile script must be loaded before Player Pass startup");
  }
  // Player names come from the published iScored-derived standings, never from
  // user-editable input. Server issuance/redemption still validates identities.
  const handles = handlesFromLegends(await fetchJson(ARCADE_BASE + "legends.json"));
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    auth: { detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });
  const integration = await mountArcadePlayerPass({
    supabase, handles, endpoint: FUNCTION_ENDPOINT,
    turnstileSiteKey: TURNSTILE_SITE_KEY, redirectTo,
  });
  return { ...integration, supabase };
}
