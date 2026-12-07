import { resolveChartItems } from "../../core/resolver";
import type { GlobalConfig } from "../../libs/config";
import { getYoukuChannel, YOUKU_CHANNELS, YOUKU_CHARTS_BY_CHANNEL, YoukuChartClient } from "./client";

export const YOUKU_CHANNEL_OPTIONS: WidgetModuleParamOption[] = YOUKU_CHANNELS.map((channel) => ({
  title: channel.title,
  value: channel.key,
}));

export function getYoukuChartOptions(channel?: string): WidgetModuleParamOption[] {
  const resolved = getYoukuChannel(channel);
  return [...YOUKU_CHARTS_BY_CHANNEL[resolved.key]];
}

export async function fetchYoukuChartVideoItems(
  params: { channel?: string; chart?: string; page: number },
  config: GlobalConfig,
): Promise<VideoItem[]> {
  const channel = getYoukuChannel(params.channel);
  const client = new YoukuChartClient();
  const rawItems = await client.fetchChart(channel.key, params.chart ?? "", params.page);
  return resolveChartItems(rawItems, config);
}

export {
  buildYoukuMtopSign,
  extractMtopCookiesFromHeaders,
  getYoukuChannel,
  parseYoukuTags,
  resolveYoukuChart,
  YOUKU_CHANNELS,
  YOUKU_CHARTS_BY_CHANNEL,
  YoukuChartClient,
} from "./client";
