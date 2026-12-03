// Shared by the dormant staging Edge Function and offline cryptographic tests.
// No provider API calls or network sends.
import { SignJWT, importPKCS8 } from "npm:jose@5.10.0";

export async function signDuelIdentityToken(
  privatePem: string,
  appId: string,
  verifiedUserId: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const signingKey = await importPKCS8(privatePem.replace(/\\n/g, "\n"), "ES256");
  return await new SignJWT({ identity: { external_id: "arcade-pass:" + verifiedUserId } })
    .setProtectedHeader({ alg: "ES256", typ: "JWT" })
    .setIssuer(appId)
    .setExpirationTime(nowSeconds + 300)
    .sign(signingKey);
}
