import { createDecipheriv } from "node:crypto";
import { expect, test } from "@rstest/core";
import { encodeWeapiPayload, randomSecretKey, rsaEncryptSecretKey } from "./weapi";

function aesCbcDecrypt(base64: string, key: string): string {
  const decipher = createDecipheriv("aes-128-cbc", Buffer.from(key), Buffer.from("0102030405060708"));
  return Buffer.concat([decipher.update(Buffer.from(base64, "base64")), decipher.final()]).toString("utf8");
}

test("encodeWeapiPayload double-encrypts JSON with the preset and secret keys", async () => {
  const secretKey = "abcdefghijklmnop";
  const payload = { cellphone: "13800000000", ctcode: "86" };
  const { params, encSecKey } = await encodeWeapiPayload(payload, secretKey);
  const inner = aesCbcDecrypt(params, secretKey);
  expect(JSON.parse(aesCbcDecrypt(inner, "0CoJUm6Qyw8W8jud"))).toEqual(payload);
  expect(encSecKey).toBe(rsaEncryptSecretKey(secretKey));
  expect(encSecKey).toMatch(/^[0-9a-f]{256}$/);
});

test("rsaEncryptSecretKey matches the widely used NeteaseCloudMusicApi vector", () => {
  // 来自 NeteaseCloudMusicApi 社区实现的已知密钥对：16 个 'F'
  expect(rsaEncryptSecretKey("FFFFFFFFFFFFFFFF")).toBe(
    "257348aecb5e556c066de214e531faadd1c55d814f9be95fd06d6bff9f4c7a41f831f6394d5a3fd2e3881736d94a02ca919d952872e7d0a50ebfa1769a7a62d512f5f1ca21aec60bc3819a9c3ffca5eca9a0dba6d6f7249b06f5965ecfff3695b54e1c28f3f624750ed39e7de08fc8493242e26dbc4484a01c76f739e135637c",
  );
});

test("randomSecretKey returns 16 base62 chars", () => {
  expect(randomSecretKey()).toMatch(/^[A-Za-z0-9]{16}$/);
});
