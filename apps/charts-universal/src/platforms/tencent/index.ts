import { resolveChartItems } from "../../core/resolver";
import type { GlobalConfig } from "../../libs/config";
import { getTencentChannel, TENCENT_CHANNELS, TENCENT_CHARTS_BY_CHANNEL, TencentChartClient } from "./client";

export const TENCENT_CHANNEL_OPTIONS: WidgetModuleParamOption[] = TENCENT_CHANNELS.map((channel) => ({
  title: channel.title,
  value: channel.key,
}));

export function getTencentChartOptions(channel?: string): WidgetModuleParamOption[] {
  const resolved = getTencentChannel(channel);
  return [...TENCENT_CHARTS_BY_CHANNEL[resolved.key]];
}

export async function fetchTencentChartVideoItems(
  params: { channel?: string; chart?: string; page: number },
  config: GlobalConfig,
): Promise<VideoItem[]> {
  const channel = getTencentChannel(params.channel);
  const client = new TencentChartClient();
  const rawItems = await client.fetchChart(channel.key, params.chart ?? "", params.page);
  return resolveChartItems(rawItems, config);
}

export {
  getTencentChannel,
  resolveTencentChart,
  TENCENT_CHANNELS,
  TENCENT_CHARTS_BY_CHANNEL,
  TencentChartClient,
} from "./client";
