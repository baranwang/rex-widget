import { expect, test } from "@rstest/core";
import { pickLoginCookie } from "./client";

test("pickLoginCookie keeps only the cookies the widget manages", () => {
  expect(
    pickLoginCookie([
      "MUSIC_U=abc123; Max-Age=1296000; Expires=Thu, 24 Dec 2026 00:00:00 GMT; Path=/; HTTPOnly",
      "__csrf=csrf456; Path=/",
      "MUSIC_R_T=ignored; Path=/api/feedback",
      "NMTID=nmt789; Path=/",
      "MUSIC_A_T=ignored",
    ]),
  ).toBe("MUSIC_U=abc123; __csrf=csrf456; NMTID=nmt789");
});

test("pickLoginCookie requires MUSIC_U", () => {
  expect(pickLoginCookie(["__csrf=x; Path=/", "MUSIC_U=; Path=/"])).toBeNull();
});
