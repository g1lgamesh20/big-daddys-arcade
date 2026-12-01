/* Production Player Pass preview bootstrap. No secrets. Branch-only, not on main.
 * Requires an operator-confirmed PUBLIC Turnstile site key for the production hostname.
 * No activation without explicit ?player_pass_preview=1 and validated configuration.
 */
import { startArcadePlayerPass } from "./player-pass-startup.js";
const params = new URLSearchParams(location.search);
if (params.get("player_pass_preview") === "1") {
  const status = document.createElement("div");
  status.id = "player-pass-preview-status";
  status.setAttribute("role", "status");
  status.style.cssText = "position:fixed;bottom:10px;left:10px;z-index:100000;background:#171026;color:white;padding:10px;border:1px solid #f49;border-radius:8px;font:13px sans-serif;max-width:360px";
  status.textContent = "Player Pass preview initializing…";
  document.body.append(status);
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    await startArcadePlayerPass({ createClient });
    status.textContent = "Player Pass preview ready (not yet production-approved).";
  } catch (e) {
    status.textContent = "Player Pass preview unavailable: " + (e?.message || "configuration incomplete");
  }
}
