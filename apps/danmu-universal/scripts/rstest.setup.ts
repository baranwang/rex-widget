import { WidgetAdaptor } from "@rexnow/libs/widget-adaptor";
import { rs } from "@rstest/core";

const entries = new Map<string, string>();
const storage: typeof WidgetAdaptor.storage = {
  get(key) {
    const value = entries.get(key);
    return value === undefined ? null : JSON.parse(value);
  },
  set(key, value) {
    if (value !== undefined) entries.set(key, JSON.stringify(value));
  },
  remove: (key) => entries.delete(key),
  keys: () => Array.from(entries.keys()),
  clear: () => entries.clear(),
};

rs.stubGlobal("Widget", { ...WidgetAdaptor, storage });
for (const name of ["WidgetMetadata", "searchDanmu", "getDetail", "getComments"]) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, {
      value: undefined,
      writable: true,
      configurable: true,
    });
  }
}
