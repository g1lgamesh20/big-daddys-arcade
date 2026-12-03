// Exercises the exact signing function imported by the dormant Edge Function.
// Ephemeral keys only; no credentials, provider calls, deployment or notifications.
import { generateKeyPair, exportPKCS8, jwtVerify } from "npm:jose@5.10.0";
import { signDuelIdentityToken } from "../supabase/functions/duel-onesignal-identity-preflight/identity-signing.ts";

const appId = "00000000-0000-4000-8000-000000000001";
const userId = "11111111-1111-4111-8111-111111111111";
const now = Math.floor(Date.now() / 1000);
const { privateKey, publicKey } = await generateKeyPair("ES256", { extractable: true });
const pem = await exportPKCS8(privateKey);
const token = await signDuelIdentityToken(pem, appId, userId, now);
const verify = (value: string, key = publicKey, issuer = appId, currentDate = new Date(now * 1000)) =>
  jwtVerify(value, key, { issuer, algorithms: ["ES256"], currentDate });

Deno.test("actual issuer signs verified player identity and five-minute expiry", async () => {
  const result = await verify(token);
  if ((result.payload.identity as { external_id?: string } | undefined)?.external_id !== "arcade-pass:" + userId) throw Error("wrong identity");
  if (result.payload.exp !== now + 300) throw Error("wrong expiration");
});

Deno.test("escaped PEM newlines supported by actual signer", async () => {
  const escaped = pem.replace(/\n/g, "\\n");
  await verify(await signDuelIdentityToken(escaped, appId, userId, now));
});

Deno.test("tampering with signed identity fails verification", async () => {
  const [header, payload, signature] = token.split(".");
  const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
  claims.identity.external_id = "arcade-pass:attacker";
  const modified = btoa(JSON.stringify(claims)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  let rejected = false;
  try { await verify([header, modified, signature].join(".")); } catch { rejected = true; }
  if (!rejected) throw Error("tampered identity accepted");
});

Deno.test("wrong OneSignal app issuer rejected", async () => {
  let rejected = false;
  try { await verify(token, publicKey, "00000000-0000-4000-8000-000000000002"); } catch { rejected = true; }
  if (!rejected) throw Error("wrong issuer accepted");
});

Deno.test("expired token rejected", async () => {
  let rejected = false;
  try { await verify(token, publicKey, appId, new Date((now + 301) * 1000)); } catch { rejected = true; }
  if (!rejected) throw Error("expired token accepted");
});

Deno.test("different public key rejected", async () => {
  const other = await generateKeyPair("ES256");
  let rejected = false;
  try { await verify(token, other.publicKey); } catch { rejected = true; }
  if (!rejected) throw Error("wrong signing key accepted");
});
