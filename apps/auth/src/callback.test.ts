import { expect, test } from "@rstest/core";
import { buildKvRedirect, parseRexKvCallback } from "./callback";

test.each([
  "rex://module-kv?id=baranwang.music.netease",
  "rexnow://module-kv?id=x",
  "rex://widget-kv?id=x",
  "https://rexnow.tv/module-kv?id=x",
  "http://192.168.1.20:8123/kv?k=token&id=x",
  "http://10.0.0.5:9000/kv?k=t",
  "http://172.20.3.4:80/kv",
])("accepts Rex KV callback %s", (raw) => {
  expect(parseRexKvCallback(raw)).not.toBeNull();
});

test.each([
  undefined,
  "",
  "not a url",
  "https://evil.example/module-kv",
  "https://rexnow.tv.evil.example/module-kv",
  "https://user:pw@rexnow.tv/module-kv",
  "rex://module-callback?id=x&action=a",
  "http://8.8.8.8/kv",
  "http://172.32.0.1/kv",
  "http://192.168.1.20:8123/callback?k=t",
  "javascript:alert(1)",
])("rejects %s", (raw) => {
  expect(parseRexKvCallback(raw)).toBeNull();
});

test("buildKvRedirect keeps callback params and encodes values", () => {
  const callback = parseRexKvCallback("http://192.168.1.20:8123/kv?k=tok&id=mod");
  if (!callback) throw new Error("callback should parse");
  const href = buildKvRedirect(callback, { "ncm:loginCookie": "MUSIC_U=a+b; __csrf=c" });
  const url = new URL(href);
  expect(url.searchParams.get("k")).toBe("tok");
  expect(url.searchParams.get("id")).toBe("mod");
  expect(url.searchParams.get("ncm:loginCookie")).toBe("MUSIC_U=a+b; __csrf=c");
  expect(buildKvRedirect(parseRexKvCallback("rex://module-kv?id=m") as URL, { a: "1" })).toBe(
    "rex://module-kv?id=m&a=1",
  );
});
