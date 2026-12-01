import { afterEach, describe, expect, it, vi } from "vitest";
import { sendWebPush, trustedPushEndpoint } from "./webpush.server";

afterEach(() => vi.unstubAllGlobals());

describe("push destination security", () => {
  it.each([
    "https://web.push.apple.com/QH/token",
    "https://fcm.googleapis.com/fcm/send/token",
    "https://updates.push.services.mozilla.com/wpush/v2/token",
    "https://wns2-db5p.notify.windows.com/w/?token=example",
  ])("retains official browser push delivery: %s", (endpoint) => {
    expect(trustedPushEndpoint(endpoint).href).toBe(endpoint);
  });

  it.each([
    "https://attacker.example/push",
    "http://web.push.apple.com/token",
    "https://127.0.0.1/push",
    "https://[::1]/push",
    "https://169.254.169.254/latest/meta-data/",
    "https://localhost/push",
    "https://web.push.apple.com.attacker.example/token",
    "https://evilnotify.windows.com/push",
    "https://attacker.example@web.push.apple.com/token",
    "https://web.push.apple.com:8443/token",
    "https://web.push.apple.com/token#fragment",
    "https://web.push.apple.com\\@attacker.example/token",
    " https://web.push.apple.com/token",
    "not-a-url",
  ])("rejects unsafe destinations before cryptography or any request: %s", async (endpoint) => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(sendWebPush({ endpoint, p256dh: "", auth: "" }, "test", "invalid-json"))
      .rejects.toThrow("Unsupported push destination");
    expect(request).not.toHaveBeenCalled();
  });

  it.each([201, 302, 307, 308])("sends an encrypted push without following redirects (status %s)", async (status) => {
    const signing = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const recipient = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const jwk = await crypto.subtle.exportKey("jwk", signing.privateKey);
    const p256dh = Buffer.from(await crypto.subtle.exportKey("raw", recipient.publicKey)).toString("base64url");
    const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
    const request = vi.fn().mockResolvedValue(new Response(null, {
      status, headers: { Location: "https://attacker.example/collect" },
    }));
    vi.stubGlobal("fetch", request);
    const result = await sendWebPush({ endpoint: "https://web.push.apple.com/QH/token", p256dh, auth }, "test", JSON.stringify(jwk));
    expect(result).toBe(status);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("https://web.push.apple.com/QH/token", expect.objectContaining({
      method: "POST", redirect: "manual", body: expect.any(Uint8Array),
    }));
  });
});