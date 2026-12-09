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

describe("showLikeCount config", () => {
  test.each([
    [{}, false],
    [{ "global.content.showLikeCount": "true" }, true],
    [{ "global.content.showLikeCount": "false" }, false],
    [{ "global.content.showLikeCount": "invalid" }, false],
    [{ "global.content.showLikeCount": true }, false],
    [{ "global.content.showLikeCount": null }, false],
  ])("parses showLikeCount from %j as %s", (input, expected) => {
    expect(globalParamsConfigSchema.parse(input).global.content.showLikeCount).toBe(expected);
  });

  test("showLikeCount keeps sibling content options", () => {
    const config = globalParamsConfigSchema.parse({
      "global.content.aggregation": "false",
      "global.content.preserveDanmakuColor": "false",
      "global.content.showLikeCount": "true",
    });
    expect(config.global.content).toMatchObject({
      aggregation: false,
      preserveDanmakuColor: false,
      showLikeCount: true,
    });
  });
});
