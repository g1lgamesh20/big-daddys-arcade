/* Duel Mode test-only integration harness.
 * Explicitly mounted by a test page. NEVER auto-load on the production arcade.
 * Backend RPCs and staging schema must be deployed/reviewed before real use.
 */
import { createDuelSupabaseBackend } from "./duel-supabase-adapter.js?v=duel-awards-20261205";
import { createDuelInvitationComposer } from "./duel-invitation-composer.js?v=character-select-20261208";
import { createVerifiedDuelInbox } from "./duel-inbox-controller.js?v=picker-guard-20261206";

export function createDuelTestExperience({
  mount, supabase, documentRef = document, windowRef = window,
  soundEnabled = () => true, canRefresh = () => true,
} = {}) {
  if (!mount?.append || !supabase?.auth?.getUser || !supabase?.rpc)
    throw new TypeError("Explicit mount and authenticated Supabase client required");
  const backend = createDuelSupabaseBackend({ supabase });
  const root = documentRef.createElement("section");
  root.className = "duel-test-experience";
  root.setAttribute("aria-label", "Duel Mode test experience");
  root.innerHTML = '<p role="status" aria-live="polite" data-duel-session></p><p data-duel-challenger hidden></p><button type="button" data-duel-signin hidden>🔐 ACTIVATE PLAYER PASS TO CHALLENGE</button><div data-duel-composer></div>';
  mount.append(root);
  const status = root.querySelector("[data-duel-session]");
  const composer = createDuelInvitationComposer({
    mount: root.querySelector("[data-duel-composer]"), backend, documentRef,
  });
  const inbox = createVerifiedDuelInbox({
    backend, mount: root, soundEnabled, documentRef, windowRef, canRefresh,
  });
  const identity = root.querySelector("[data-duel-challenger]");
  const signIn = root.querySelector("[data-duel-signin]");
  function showIdentity(handle) {
    identity.hidden = !handle;
    identity.textContent = handle ? "CHALLENGING AS: " + handle + " (YOUR VERIFIED PLAYER PASS)" : "";
    signIn.hidden = !!handle;
  }
  signIn.addEventListener("click", () => windowRef.dispatchEvent(new CustomEvent("arcade-duel-signin-requested")));
  let generation = 0, destroyed = false;
  showIdentity(null);
  async function activate() {
    const ticket = ++generation;
    backend.revoke();
    composer.deactivate();
    inbox.deactivate();
    status.textContent = "Verifying Player Pass…";
    let verified = false;
    try { verified = await backend.verify(); }
    catch { verified = false; }
    if (destroyed || ticket !== generation) return false;
    if (!verified) {
      status.textContent = "Verified Player Pass required. Duel Mode is unavailable.";
      return false;
    }
    showIdentity(backend.getVerifiedHandle());
    status.textContent = "Player Pass verified. Ready to challenge.";
    await Promise.all([composer.refresh(), inbox.refresh({ newOpening: true })]);
    return !destroyed && ticket === generation && backend.isVerified();
  }
  function deactivate() {
    ++generation;
    backend.revoke();
    composer.deactivate();
    inbox.deactivate();
    showIdentity(null);
    status.textContent = "Activate your Player Pass to challenge a rival.";
  }
  function onVerificationStart() { deactivate(); }
  function onVerified() { void activate(); }
  windowRef.addEventListener("arcade-player-pass-verification-started", onVerificationStart);
  windowRef.addEventListener("arcade-player-pass-activated", onVerified);
  status.textContent = "Verify Player Pass to enter the arena.";
  return {
    element: root, activate, deactivate, isVerified: backend.isVerified,
    refresh() { if (!destroyed && backend.isVerified() && canRefresh()) return Promise.all([composer.refresh(), inbox.refresh()]); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      deactivate();
      windowRef.removeEventListener("arcade-player-pass-verification-started", onVerificationStart);
      windowRef.removeEventListener("arcade-player-pass-activated", onVerified);
      composer.destroy();
      inbox.destroy();
      root.remove();
    },
  };
}

