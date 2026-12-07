import { resolveChartItems } from "../../core/resolver";
import type { GlobalConfig } from "../../libs/config";
import { BILIBILI_CHANNELS, BILIBILI_CHARTS_BY_CHANNEL, BilibiliChartClient, getBilibiliChannel } from "./client";

export const BILIBILI_CHANNEL_OPTIONS: WidgetModuleParamOption[] = BILIBILI_CHANNELS.map((channel) => ({
  title: channel.title,
  value: channel.key,
}));

export function getBilibiliChartOptions(channel?: string): WidgetModuleParamOption[] {
  const resolved = getBilibiliChannel(channel);
  return [...BILIBILI_CHARTS_BY_CHANNEL[resolved.key]];
}

export async function fetchBilibiliChartVideoItems(
  params: { channel?: string; chart?: string; page: number },
  config: GlobalConfig,
): Promise<VideoItem[]> {
  const channel = getBilibiliChannel(params.channel);
  const client = new BilibiliChartClient();
  const rawItems = await client.fetchChart(channel.key, params.chart ?? "", params.page);
  return resolveChartItems(rawItems, config);
}

export {
  BILIBILI_CHANNELS,
  BILIBILI_CHARTS_BY_CHANNEL,
  BilibiliChartClient,
  getBilibiliChannel,
  parseBilibiliRating,
  parseBilibiliReleaseDate,
  resolveBilibiliChart,
} from "./client";
