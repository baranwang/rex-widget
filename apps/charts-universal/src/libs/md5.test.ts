import crypto from "node:crypto";
import { describe, expect, test } from "@rstest/core";
import "./text-encoding";
import { md5Hex } from "./md5";

describe("md5Hex", () => {
  test("matches RFC 1321 test vectors", () => {
    expect(md5Hex("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(md5Hex("a")).toBe("0cc175b9c0f1b6a831c399e269772661");
    expect(md5Hex("abc")).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(md5Hex("message digest")).toBe("f96b697d7cb7938d525a2f31aaf161d0");
    expect(md5Hex("abcdefghijklmnopqrstuvwxyz")).toBe("c3fcd3d76192e4007dfb496cca67e13b");
    expect(md5Hex("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")).toBe(
      "d174ab98d277d9f5a5611c2c9f419d9f",
    );
  });

  test("matches Node crypto MD5 for UTF-8 and Youku MTOP signing payloads", () => {
    const samples = [
      "57feed3eb499c842543d1426a51c7afe&1796632145952&24679788&{}",
      '&1796633000000&24679788&{"ms_codes":"2019041100","title":"疾风劲草"}',
      "优酷热度榜·电视剧2026🔥".repeat(12),
    ];

    for (const sample of samples) {
      const expected = crypto.createHash("md5").update(sample, "utf8").digest("hex");
      expect(md5Hex(sample)).toBe(expected);
    }
  });
});
