import { resolveChartItems } from "../../core/resolver";
import type { GlobalConfig } from "../../libs/config";
import { getMgtvChannel, MGTV_CHANNELS, MGTV_CHARTS_BY_CHANNEL, MgtvChartClient } from "./client";

export const MGTV_CHANNEL_OPTIONS: WidgetModuleParamOption[] = MGTV_CHANNELS.map((channel) => ({
  title: channel.title,
  value: channel.key,
}));

export function getMgtvChartOptions(channel?: string): WidgetModuleParamOption[] {
  const resolved = getMgtvChannel(channel);
  return [...MGTV_CHARTS_BY_CHANNEL[resolved.key]];
}

export async function fetchMgtvChartVideoItems(
  params: { channel?: string; chart?: string; page: number },
  config: GlobalConfig,
): Promise<VideoItem[]> {
  const channel = getMgtvChannel(params.channel);
  const client = new MgtvChartClient();
  const rawItems = await client.fetchChart(channel.key, params.chart ?? "", params.page);
  return resolveChartItems(rawItems, config);
}

export {
  getMgtvChannel,
  MGTV_CHANNELS,
  MGTV_CHARTS_BY_CHANNEL,
  MgtvChartClient,
  resolveMgtvChart,
} from "./client";
