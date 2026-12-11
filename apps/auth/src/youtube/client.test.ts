import { afterEach, expect, rs, test } from "@rstest/core";
import app from "../index";

const env = { YOUTUBE_CLIENT_ID: "cid", YOUTUBE_CLIENT_SECRET: "secret" };

function mockGoogle(status: number, body: unknown) {
  const calls: URLSearchParams[] = [];
  rs.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    calls.push(new URLSearchParams(String(init?.body)));
    return new Response(JSON.stringify(body), { status });
  });
  return calls;
}

function post(path: string, body: unknown, bindings: object = env) {
  return app.request(
    `/youtube/api${path}`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    bindings,
  );
}

const callback = "rex://module-kv?id=baranwang.music.youtube";
const deviceCode = "AH-1Ng0aBcDeFgHiJkLmNoP";

afterEach(() => {
  rs.restoreAllMocks();
});

test("device login links straight to the prefilled Google page", async () => {
  mockGoogle(200, {
    device_code: "AH-1Ng0aBcDeFgHiJkLmNoP",
    user_code: "ABC-DEF-GHIJ",
    verification_url: "https://www.google.com/device",
    expires_in: 1800,
    interval: 5,
  });
  const res = await post("/device", {});
  const data = (await res.json()) as { verificationUrl: string; svg: string };
  expect(data.verificationUrl).toBe("https://www.google.com/device?user_code=ABC-DEF-GHIJ");
  expect(data.svg).toContain("<svg");
});

test("poll reports pending authorization as waiting", async () => {
  mockGoogle(428, { error: "authorization_pending" });
  const res = await post("/device/poll", { deviceCode, callback });
  expect(await res.json()).toEqual({ status: "waiting" });
});

test("poll redirects the token to the Rex callback on success", async () => {
  const calls = mockGoogle(200, { access_token: "ya29.a", refresh_token: "1//r", expires_in: 3599 });
  const res = await post("/device/poll", { deviceCode, callback });
  const data = (await res.json()) as { status: string; redirect: string };
  expect(data.status).toBe("success");
  const stored = JSON.parse(new URL(data.redirect).searchParams.get("ytm:loginToken") ?? "{}");
  expect(stored).toMatchObject({ accessToken: "ya29.a", refreshToken: "1//r" });
  expect(stored.expiresAt).toBeGreaterThan(Date.now());
  expect(calls[0]?.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:device_code");
  expect(calls[0]?.get("client_secret")).toBe("secret");
});

test("poll rejects callbacks that are not Rex KV addresses", async () => {
  const res = await post("/device/poll", { deviceCode, callback: "https://evil.example/module-kv" });
  expect(res.status).toBe(400);
});

test("refresh keeps the old refresh token and maps invalid_grant to 401", async () => {
  mockGoogle(200, { access_token: "ya29.b", expires_in: 3599 });
  const ok = await post("/refresh", { refreshToken: "1//refresh-token" });
  expect(await ok.json()).toMatchObject({ accessToken: "ya29.b", refreshToken: "1//refresh-token" });

  rs.restoreAllMocks();
  mockGoogle(400, { error: "invalid_grant" });
  const expired = await post("/refresh", { refreshToken: "1//refresh-token" });
  expect(expired.status).toBe(401);
});

test("reports a missing OAuth client instead of calling Google", async () => {
  const res = await post("/device", {}, {});
  expect(res.status).toBe(502);
});
