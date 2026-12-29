/**
 * 接线口径:共享片段在宿主 .tsx 上开启对齐类规则,EasyUI 自己的 src 上关掉
 * (原语本来就要构造卡片表面、定义排版)。
 */
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

import { easyUiPlugin } from "./index.mjs";
import smells, {
  ALIGNMENT_RULES,
  CARD_FILTER_RULES,
  DEMO_RULES,
  FORMAT_RULES,
  HEADER_RULES,
  LOADER_RULES,
  MOTION_RULES,
  STALE_RULES,
  TABLE_COLUMN_RULES,
  TABLE_JSX_RULES,
  TABLE_RULES,
  TEST_ID_RULES,
} from "../../eslint.smells.config.mjs";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

async function rulesFor(rel, overrideConfig, rules = ALIGNMENT_RULES) {
  const eslint = overrideConfig
    ? new ESLint({ cwd: REPO_ROOT, overrideConfigFile: true, overrideConfig })
    : new ESLint({ cwd: REPO_ROOT });
  const config = await eslint.calculateConfigForFile(rel);
  return Object.fromEntries(rules.map((rule) => [rule, config.rules?.[rule]?.[0]]));
}

const ON = Object.fromEntries(ALIGNMENT_RULES.map((rule) => [rule, 2]));
const OFF = Object.fromEntries(ALIGNMENT_RULES.map((rule) => [rule, 0]));

const MOTION_ON = Object.fromEntries(MOTION_RULES.map((rule) => [rule, 2]));
const MOTION_OFF = Object.fromEntries(MOTION_RULES.map((rule) => [rule, 0]));

const FORMAT_ON = Object.fromEntries(FORMAT_RULES.map((rule) => [rule, 2]));
const FORMAT_OFF = Object.fromEntries(FORMAT_RULES.map((rule) => [rule, 0]));

const TABLE_ON = Object.fromEntries(TABLE_RULES.map((rule) => [rule, 2]));
const TABLE_OFF = Object.fromEntries(TABLE_RULES.map((rule) => [rule, 0]));

const TEST_ID_ON = Object.fromEntries(TEST_ID_RULES.map((rule) => [rule, 2]));
const TEST_ID_OFF = Object.fromEntries(TEST_ID_RULES.map((rule) => [rule, 0]));

const LOADER_ON = Object.fromEntries(LOADER_RULES.map((rule) => [rule, 2]));
const LOADER_OFF = Object.fromEntries(LOADER_RULES.map((rule) => [rule, 0]));

const STALE_ON = Object.fromEntries(STALE_RULES.map((rule) => [rule, 2]));
const STALE_OFF = Object.fromEntries(STALE_RULES.map((rule) => [rule, 0]));

const DEMO_ON = Object.fromEntries(DEMO_RULES.map((rule) => [rule, 2]));
const DEMO_OFF = Object.fromEntries(DEMO_RULES.map((rule) => [rule, 0]));

const HEADER_ON = Object.fromEntries(HEADER_RULES.map((rule) => [rule, 2]));
const HEADER_OFF = Object.fromEntries(HEADER_RULES.map((rule) => [rule, 0]));

const CARD_FILTER_ON = Object.fromEntries(CARD_FILTER_RULES.map((rule) => [rule, 2]));
const CARD_FILTER_OFF = Object.fromEntries(CARD_FILTER_RULES.map((rule) => [rule, 0]));

describe("easy-ui 规则接线", () => {
  it("宿主只展开共享片段时,.tsx 上两条规则都是 error", async () => {
    // 共享片段里的其它坏味道规则依赖宿主自带的 @typescript-eslint 插件,这里只取对齐块验证接线。
    const alignmentOnly = smells.filter((block) => block.name === "easyui/smells/alignment");
    expect(alignmentOnly).toHaveLength(1);
    expect(await rulesFor("app/page.tsx", alignmentOnly)).toEqual(ON);
  });

  it("EasyUI 自己的 src 上两条规则关掉", async () => {
    expect(await rulesFor("src/primitives/stat-card.tsx")).toEqual(OFF);
  });

  it("动效类三条规则在宿主 .tsx / .ts 上都是 error", async () => {
    const motionOnly = smells.filter((block) => block.name === "easyui/smells/motion");
    expect(motionOnly).toHaveLength(1);
    expect(await rulesFor("app/page.tsx", motionOnly, MOTION_RULES)).toEqual(MOTION_ON);
    expect(await rulesFor("lib/anim.ts", motionOnly, MOTION_RULES)).toEqual(MOTION_ON);
  });

  it("EasyUI 自己的 src 上动效类规则关掉(.tsx 与 .ts)", async () => {
    expect(await rulesFor("src/primitives/stat-card.tsx", undefined, MOTION_RULES)).toEqual(MOTION_OFF);
    expect(await rulesFor("src/primitives/use-reveal.ts", undefined, MOTION_RULES)).toEqual(MOTION_OFF);
  });

  it("格式化 / 语言路径类两条规则在宿主 .tsx / .ts 上都是 error", async () => {
    const formatOnly = smells.filter((block) => block.name === "easyui/smells/format");
    expect(formatOnly).toHaveLength(1);
    expect(await rulesFor("app/page.tsx", formatOnly, FORMAT_RULES)).toEqual(FORMAT_ON);
    expect(await rulesFor("lib/dates.ts", formatOnly, FORMAT_RULES)).toEqual(FORMAT_ON);
  });

  it("EasyUI 自己的 src 上格式化 / 语言路径类规则关掉(.tsx 与 .ts)", async () => {
    expect(await rulesFor("src/primitives/stat-card.tsx", undefined, FORMAT_RULES)).toEqual(FORMAT_OFF);
    expect(await rulesFor("src/format.ts", undefined, FORMAT_RULES)).toEqual(FORMAT_OFF);
  });

  it("表格类规则在宿主 .tsx / .jsx 上全是 error;列定义规则在 .ts / .mts / .js 上也是 error", async () => {
    const tableBlocks = smells.filter((block) => block.name === "easyui/smells/table" || block.name === "easyui/smells/table-columns");
    expect(tableBlocks).toHaveLength(2);
    expect(await rulesFor("app/tasks/task-table.tsx", tableBlocks, TABLE_RULES)).toEqual(TABLE_ON);
    expect(await rulesFor("app/tasks/task-table.jsx", tableBlocks, TABLE_RULES)).toEqual(TABLE_ON);
    const columnOn = Object.fromEntries(TABLE_COLUMN_RULES.map((rule) => [rule, 2]));
    for (const file of ["app/tasks/columns.ts", "app/tasks/columns.mts", "app/tasks/columns.js"]) {
      expect(await rulesFor(file, tableBlocks, TABLE_COLUMN_RULES)).toEqual(columnOn);
      expect(await rulesFor(file, tableBlocks, TABLE_JSX_RULES)).toEqual(Object.fromEntries(TABLE_JSX_RULES.map((rule) => [rule, undefined])));
    }
  });

  it("EasyUI 自己的 src 上表格类规则关掉", async () => {
    expect(await rulesFor("src/table/table-columns.tsx", undefined, TABLE_RULES)).toEqual(TABLE_OFF);
  });

  it("测试约定类规则只管宿主 .tsx / .jsx,是 error", async () => {
    const testIdOnly = smells.filter((block) => block.name === "easyui/smells/test-id");
    expect(testIdOnly).toHaveLength(1);
    expect(await rulesFor("app/tasks/task-table.tsx", testIdOnly, TEST_ID_RULES)).toEqual(TEST_ID_ON);
    expect(await rulesFor("app/tasks/task-table.jsx", testIdOnly, TEST_ID_RULES)).toEqual(TEST_ID_ON);
  });

  it("EasyUI 自己的 src 上测试约定类规则关掉", async () => {
    expect(await rulesFor("src/primitives/button.tsx", undefined, TEST_ID_RULES)).toEqual(TEST_ID_OFF);
  });
});

describe("easy-ui 规则接线(数据加载 / 刷新遮罩 / 演示 / 页头)", () => {
  it("数据加载类规则在宿主 .tsx / .ts 上都是 error", async () => {
    const loaderOnly = smells.filter((block) => block.name === "easyui/smells/loader");
    expect(loaderOnly).toHaveLength(1);
    expect(await rulesFor("app/orders/page.tsx", loaderOnly, LOADER_RULES)).toEqual(LOADER_ON);
    expect(await rulesFor("lib/use-orders.ts", loaderOnly, LOADER_RULES)).toEqual(LOADER_ON);
  });

  it("EasyUI 自己的 src 上数据加载类规则关掉(.tsx 与 .ts)", async () => {
    expect(await rulesFor("src/table/data-table.tsx", undefined, LOADER_RULES)).toEqual(LOADER_OFF);
    expect(await rulesFor("src/data/use-async-data.ts", undefined, LOADER_RULES)).toEqual(LOADER_OFF);
  });

  it("刷新遮罩类规则只管宿主 .tsx / .jsx,是 error", async () => {
    const staleOnly = smells.filter((block) => block.name === "easyui/smells/stale");
    expect(staleOnly).toHaveLength(1);
    expect(await rulesFor("app/customers/tab-body.tsx", staleOnly, STALE_RULES)).toEqual(STALE_ON);
    expect(await rulesFor("app/customers/tab-body.jsx", staleOnly, STALE_RULES)).toEqual(STALE_ON);
  });

  it("EasyUI 自己的 src 上刷新遮罩类规则关掉", async () => {
    expect(await rulesFor("src/primitives/keep-previous-frame.tsx", undefined, STALE_RULES)).toEqual(STALE_OFF);
  });

  it("演示隔离类规则在宿主 .tsx / .ts 上都是 error", async () => {
    const demoOnly = smells.filter((block) => block.name === "easyui/smells/demo");
    expect(demoOnly).toHaveLength(1);
    expect(await rulesFor("lib/platform-api.ts", demoOnly, DEMO_RULES)).toEqual(DEMO_ON);
    expect(await rulesFor("components/shell.tsx", demoOnly, DEMO_RULES)).toEqual(DEMO_ON);
  });

  it("EasyUI 自己的 src 上演示隔离类规则关掉", async () => {
    expect(await rulesFor("src/demo/mode.ts", undefined, DEMO_RULES)).toEqual(DEMO_OFF);
  });

  it("页头类规则只管宿主 .tsx / .jsx,是 error", async () => {
    const headerOnly = smells.filter((block) => block.name === "easyui/smells/header");
    expect(headerOnly).toHaveLength(1);
    expect(await rulesFor("app/orders/page.tsx", headerOnly, HEADER_RULES)).toEqual(HEADER_ON);
    expect(await rulesFor("app/orders/page.jsx", headerOnly, HEADER_RULES)).toEqual(HEADER_ON);
  });

  it("EasyUI 自己的 src 上页头类规则关掉", async () => {
    expect(await rulesFor("src/templates/page-header.tsx", undefined, HEADER_RULES)).toEqual(HEADER_OFF);
  });

  it("卡片内联筛选规则只管宿主 .tsx / .jsx,是 error;EasyUI 自己的 src 上关掉,且已加入 plugin.configs.recommended", async () => {
    const cardFilterOnly = smells.filter((block) => block.name === "easyui/smells/card-filter");
    expect(cardFilterOnly).toHaveLength(1);
    expect(await rulesFor("app/orders/page.tsx", cardFilterOnly, CARD_FILTER_RULES)).toEqual(CARD_FILTER_ON);
    expect(await rulesFor("app/orders/page.jsx", cardFilterOnly, CARD_FILTER_RULES)).toEqual(CARD_FILTER_ON);
    expect(await rulesFor("src/primitives/card.tsx", undefined, CARD_FILTER_RULES)).toEqual(CARD_FILTER_OFF);
    expect(easyUiPlugin.configs.recommended.rules["easy-ui/no-lonely-card-filter"]).toBe("error");
  });
});
