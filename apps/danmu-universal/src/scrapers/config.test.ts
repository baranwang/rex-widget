import { describe, expect, test } from "@rstest/core";
import { globalParamsConfigSchema } from "./config";

describe("preserveDanmakuColor config", () => {
  test.each([
    [{}, true],
    [{ "global.content.preserveDanmakuColor": "true" }, true],
    [{ "global.content.preserveDanmakuColor": "false" }, false],
    [{ "global.content.preserveDanmakuColor": "invalid" }, true],
    [{ "global.content.preserveDanmakuColor": false }, true],
    [{ "global.content.preserveDanmakuColor": "off" }, true],
    [{ "global.content.preserveDanmakuColor": "0" }, true],
    [{ "global.content.preserveDanmakuColor": "FALSE" }, true],
    [{ "global.content.preserveDanmakuColor": null }, true],
    [{ "global.content.preserveDanmakuColor": ["false"] }, true],
  ])("parses preserveDanmakuColor from %j as %s", (input, expected) => {
    expect(globalParamsConfigSchema.parse(input).global.content.preserveDanmakuColor).toBe(expected);
  });

  test("preserveDanmakuColor keeps shared configuration", () => {
    const config = globalParamsConfigSchema.parse({
      "global.content.aggregation": "false",
      "provider.renren.mode": "choice",
      "global.content.preserveDanmakuColor": "false",
    });

    expect(config.global.content.aggregation).toBe(false);
    expect(config.provider.renren.mode).toBe("choice");
    expect(config.global.content.preserveDanmakuColor).toBe(false);
    expect(config.global.experimental.doubanHistory.enabled).toBe(false);
  });
});

describe("minLikeCount config", () => {
  test.each([
    [{}, 0],
    [{ "global.content.minLikeCount": "0" }, 0],
    [{ "global.content.minLikeCount": "10" }, 10],
    [{ "global.content.minLikeCount": "50" }, 50],
    [{ "global.content.minLikeCount": "100" }, 100],
    [{ "global.content.minLikeCount": "200" }, 0],
    [{ "global.content.minLikeCount": 50 }, 0],
    [{ "global.content.minLikeCount": "true" }, 0],
    [{ "global.content.minLikeCount": null }, 0],
  ])("parses minLikeCount from %j as %s", (input, expected) => {
    expect(globalParamsConfigSchema.parse(input).global.content.minLikeCount).toBe(expected);
  });

  test("minLikeCount keeps sibling content options", () => {
    const config = globalParamsConfigSchema.parse({
      "global.content.aggregation": "false",
      "global.content.preserveDanmakuColor": "false",
      "global.content.minLikeCount": "50",
    });
    expect(config.global.content).toMatchObject({
      aggregation: false,
      preserveDanmakuColor: false,
      minLikeCount: 50,
    });
  });
});
