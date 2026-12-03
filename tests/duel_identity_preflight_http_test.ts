// HTTP guard tests against the REAL dormant handler; no Supabase or OneSignal network.
// All requests are rejected before createClient/getUser, even if environment has credentials.
import { handleDuelIdentityPreflight } from "../supabase/functions/duel-onesignal-identity-preflight/index.ts";

const allowed = "https://g1lgamesh20.github.io";
const req = (origin: string, method = "POST", authorization?: string) =>
  new Request("https://localhost/duel-onesignal-identity-preflight", {
    method,
    headers: { origin, ...(authorization ? { authorization } : {}) },
  });

Deno.test("rejects foreign origin before authentication", async () => {
  const response = await handleDuelIdentityPreflight(req("https://attacker.example"));
  if (response.status !== 403 || (await response.json()).error !== "origin_not_allowed")
    throw Error("origin guard failed");
});

Deno.test("rejects unsupported HTTP methods", async () => {
  const response = await handleDuelIdentityPreflight(req(allowed, "GET"));
  if (response.status !== 405) throw Error("method guard failed");
});

Deno.test("rejects missing bearer credential", async () => {
  const response = await handleDuelIdentityPreflight(req(allowed));
  if (response.status !== 401) throw Error("missing bearer accepted");
});

Deno.test("rejects malformed bearer credential", async () => {
  const response = await handleDuelIdentityPreflight(req(allowed, "POST", "Bearer token with spaces"));
  if (response.status !== 401) throw Error("malformed bearer accepted");
});

Deno.test("production project boundary rejects before network access", async () => {
  const previous = Deno.env.get("SUPABASE_URL");
  try {
    Deno.env.set("SUPABASE_URL", "https://jrqzwlowxofnyqpmjgkg.supabase.co");
    const response = await handleDuelIdentityPreflight(req(allowed, "POST", "Bearer synthetic-token"));
    if (response.status !== 503 || (await response.json()).error !== "staging_project_required")
      throw Error("production boundary failed");
  } finally {
    if (previous === undefined) Deno.env.delete("SUPABASE_URL");
    else Deno.env.set("SUPABASE_URL", previous);
  }
});

Deno.test("responses prevent caching and expose no cross-origin wildcard", async () => {
  const response = await handleDuelIdentityPreflight(req("https://attacker.example"));
  if (response.headers.get("cache-control") !== "no-store") throw Error("cache allowed");
  if (response.headers.get("access-control-allow-origin") === "*") throw Error("wildcard origin");
});
