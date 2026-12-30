/* Player Pass production bootstrap. Public configuration only; server verifies authorization. */
import { startArcadePlayerPass } from "./player-pass-startup.js?v=moments-reaction-details-20261230";
try {
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  await startArcadePlayerPass({ createClient });
} catch (error) {
  // Never cover the existing arcade UI with a persistent preview-status overlay.
  console.error("Player Pass unavailable:", error);
}
