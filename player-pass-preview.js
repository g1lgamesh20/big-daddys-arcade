/* Player Pass production bootstrap. Public configuration only; backend validates authorization. */
import { startArcadePlayerPass } from "./player-pass-startup.js";
// Production rollout: initialize on the normal installed PWA URL as well.
{
  const status = document.createElement("div");
  status.id = "player-pass-preview-status";
  status.setAttribute("role", "status");
  status.style.cssText = "position:fixed;bottom:10px;left:10px;z-index:100000;background:#171026;color:white;padding:10px;border:1px solid #f49;border-radius:8px;font:13px sans-serif;max-width:360px";
  status.textContent = "Player Pass initializing…";
  document.body.append(status);
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    await startArcadePlayerPass({ createClient });
    status.textContent = "Player Pass ready.";
  } catch (e) {
    status.textContent = "Player Pass unavailable: " + (e?.message || "configuration incomplete");
  }
}
