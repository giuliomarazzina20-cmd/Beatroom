// @ts-nocheck -- WebCrypto BufferSource generics are too strict for Uint8Array here
// Standard Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) using WebCrypto only.
const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");
const fromB64u = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

export type PushSub = { endpoint: string; p256dh: string; auth: string };

// Validate at the shared send boundary, including subscriptions stored before
// this protection existed. Both test pushes and notification delivery use it.
export function trustedPushEndpoint(endpoint: string): URL {
  if (endpoint.length > 4096 || /[\s\\]/.test(endpoint)) throw new Error("Unsupported push destination");
  let url: URL;
  try { url = new URL(endpoint); }
  catch { throw new Error("Unsupported push destination"); }
  const officialHost = [
    "web.push.apple.com",
    "fcm.googleapis.com",
    "updates.push.services.mozilla.com",
  ].includes(url.hostname) || /^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname);
  if (url.protocol !== "https:" || !officialHost || url.port || url.username || url.password || url.hash) {
    throw new Error("Unsupported push destination");
  }
  return url;
}

export async function sendWebPush(sub: PushSub, payload: string, jwkJson: string): Promise<number> {
  const endpoint = trustedPushEndpoint(sub.endpoint);
  const jwk = JSON.parse(jwkJson) as JsonWebKey;
  if (!jwk.x || !jwk.y) throw new Error("Invalid push configuration");
  const vapidPub = cat(new Uint8Array([4]), fromB64u(jwk.x), fromB64u(jwk.y));
  const signKey = await crypto.subtle.importKey("jwk", { ...jwk, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const aud = endpoint.origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:hello@beatroom.app" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signKey, enc.encode(`${head}.${body}`));
  const jwt = `${head}.${body}.${b64u(sig)}`;

  // Encrypt payload
  const uaPub = fromB64u(sub.p256dh);
  const authSecret = fromB64u(sub.auth);
  const eph = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, cat(enc.encode("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, cat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  const bodyBytes = cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);

  const res = await fetch(endpoint.href, {
    method: "POST",
    // Worker supports manual (not error). A redirect is a failed delivery;
    // never forward encrypted payload or VAPID credentials to its Location.
    redirect: "manual",
    headers: { Authorization: `vapid t=${jwt}, k=${b64u(vapidPub)}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
    body: bodyBytes,
  });
  if (!res.ok) console.error(`push failed [${res.status}]: ${await res.text().catch(() => "")}`);
  return res.status;
}
