import { WidgetAdaptor } from "@rexnow/libs/widget-adaptor";
import { rs } from "@rstest/core";

rs.stubGlobal("Widget", WidgetAdaptor);

const widgetGlobals = [
  "WidgetMetadata",
  "loadHome",
  "loadBanners",
  "loadCharts",
  "loadNewReleases",
  "loadGenres",
  "loadRadios",
  "loadPodcasts",
  "loadArtists",
  "loadLibrary",
  "loadSubtitle",
  "search",
  "loadDetail",
  "loginNetease",
  "logoutNetease",
];

for (const name of widgetGlobals) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, {
      value: undefined,
      writable: true,
      configurable: true,
    });
  }
}
