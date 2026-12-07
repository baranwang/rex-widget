import { WidgetAdaptor } from "@rexnow/libs/widget-adaptor";
import { rs } from "@rstest/core";

rs.stubGlobal("Widget", WidgetAdaptor);
for (const name of [
  "WidgetMetadata",
  "loadTencentCharts",
  "loadTencentChartOptions",
  "loadIqiyiCharts",
  "loadIqiyiChartOptions",
  "loadYoukuCharts",
  "loadYoukuChartOptions",
  "loadMgtvCharts",
  "loadMgtvChartOptions",
  "loadBilibiliCharts",
  "loadBilibiliChartOptions",
  "loadDetail",
]) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, {
      value: undefined,
      writable: true,
      configurable: true,
    });
  }
}
