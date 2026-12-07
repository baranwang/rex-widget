import { resolveChartItems } from "../../core/resolver";
import type { GlobalConfig } from "../../libs/config";
import { getIqiyiChannel, IQIYI_CHANNELS, IQIYI_CHARTS_BY_CHANNEL, IqiyiChartClient } from "./client";

export const IQIYI_CHANNEL_OPTIONS: WidgetModuleParamOption[] = IQIYI_CHANNELS.map((channel) => ({
  title: channel.title,
  value: channel.key,
}));

export function getIqiyiChartOptions(channel?: string): WidgetModuleParamOption[] {
  const resolved = getIqiyiChannel(channel);
  return [...IQIYI_CHARTS_BY_CHANNEL[resolved.key]];
}

export async function fetchIqiyiChartVideoItems(
  params: { channel?: string; chart?: string; page: number },
  config: GlobalConfig,
): Promise<VideoItem[]> {
  const channel = getIqiyiChannel(params.channel);
  const client = new IqiyiChartClient();
  const rawItems = await client.fetchChart(channel.key, params.chart ?? "", params.page);
  return resolveChartItems(rawItems, config);
}

export {
  getIqiyiChannel,
  IQIYI_CHANNELS,
  IQIYI_CHARTS_BY_CHANNEL,
  IqiyiChartClient,
  parseIqiyiTags,
  resolveIqiyiChart,
} from "./client";
