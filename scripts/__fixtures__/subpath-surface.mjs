// subpath-imports 转换与 suggest-root-import 检测器共用的夹具:一份缩小的 api-surface.json + package.json#exports。
// 刻意覆盖:区域入口与叶子入口并存(取导出最少的)、只在根入口有的名字、种类不一致、测试入口、/index 别名、并列。
const ENTRIES = {
  ".": {
    Button: "component",
    ButtonProps: "type",
    buttonClasses: "function",
    Card: "component",
    CardProps: "type",
    Field: "component",
    DataTable: "component",
    DataTableProps: "type",
    useAsyncData: "hook",
    invalidateAsyncData: "function",
    CONTROL: "const",
    DURATION: "const",
    AntdThing: "component",
    Dup: "component",
    EasyUIProvider: "component",
  },
  "./primitives": { Button: "component", ButtonProps: "type", buttonClasses: "function", Card: "component", CardProps: "type", Field: "component" },
  "./primitives/button": { Button: "component", ButtonProps: "type", buttonClasses: "function" },
  "./primitives/card": { Card: "component", CardProps: "type" },
  "./table": { DataTable: "component", DataTableProps: "type", Dup: "type" },
  "./data": { useAsyncData: "hook", invalidateAsyncData: "function", readAsyncData: "function" },
  "./testing": { invalidateAsyncData: "function" },
  "./tokens": { CONTROL: "const", DURATION: "const", OTHER: "const" },
  "./control-tokens": { CONTROL: "const" },
  "./motion": { DURATION: "const" },
  "./antd": { AntdThing: "component", Other: "component" },
  "./antd/index": { AntdThing: "component" },
};

export const SURFACE_TEXT = JSON.stringify({ _comment: "fixture", entries: ENTRIES, dataParts: [] });

export const PACKAGE_TEXT = JSON.stringify({
  name: "@easy-enterprise/ui",
  version: "0.12.0",
  exports: {
    ".": "./src/index.ts",
    "./primitives": "./src/primitives/index.ts",
    "./primitives/button": "./src/primitives/button.tsx",
    "./primitives/card": "./src/primitives/card.tsx",
    "./table": "./src/table/index.ts",
    "./data": "./src/data/index.ts",
    "./testing": "./src/testing.tsx",
    "./tokens": "./src/tokens.ts",
    "./control-tokens": "./src/control-tokens.ts",
    "./motion": "./src/motion.ts",
    "./antd": "./src/antd/index.tsx",
    "./antd/*": "./src/antd/*.tsx",
  },
});

/** transformText 的 packageText 参数:只认这两份夹具文件。 */
export function fixturePackageText(rel) {
  if (rel === "api-surface.json") return SURFACE_TEXT;
  if (rel === "package.json") return PACKAGE_TEXT;
  return null;
}
