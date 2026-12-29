/**
 * easy-ui/no-lonely-card-filter 单测(eslint RuleTester,跑在 vitest 里)。
 *
 * 带 CardHeader 的 Card 内,FilterBar / SegmentedToggle / FilterToggleChip(以及宿主通过 wrappers / extraFilterComponents
 * 追加的 ListFilterBar、MoneyModeToggle 等)不能作为 CardBody 或 CardInset 的首个子节点单独占一行,
 * 应「放到 CardHeader toolbar，与标题同行」。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { noLonelyCardFilter } from "./no-lonely-card-filter.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const languageOptions = {
  ecmaVersion: "latest",
  sourceType: "module",
  parserOptions: { ecmaFeatures: { jsx: true } },
};
const tester = new RuleTester({ languageOptions });
const tsTester = new RuleTester({ languageOptions: { ...languageOptions, parser: tsParser } });

const FILTER_TARGET = "CardHeader filters（快筛，靠左紧跟标题）";
const TOOLBAR_TARGET = "CardHeader toolbar（搜索 / 视图切换，靠右）";
const MIXED_TARGET = "CardHeader filters（快筛）或 toolbar（搜索 / 视图切换）";

const lonely = (found, container = "CardBody", target = FILTER_TARGET) => ({
  messageId: "lonelyCardFilter",
  data: { found, container, target },
});

tester.run("easy-ui/no-lonely-card-filter", noLonelyCardFilter, {
  valid: [
    // 合规:视图切换放到 CardHeader toolbar,快筛放到 CardHeader filters,与标题同行
    `const c = <Card><CardHeader title="回款记录" toolbar={<SegmentedToggle options={o} value={v} onChange={set} />} /><CardBody><DataTable /></CardBody></Card>;`,
    `const c = <Card flush><CardHeader title="明细" filters={<FilterToggleChip label="只看逾期" pressed={p} onToggle={t} />} /><CardBody flush><DataTable /></CardBody></Card>;`,
    // 没有 CardHeader 的卡片(如卡顶直接是 TabList 或纯筛选 + 表格卡片):允许在 CardBody / CardInset 首子放 FilterBar
    `const c = <Card flush><TabList inset /><CardInset><FilterBar><Input /></FilterBar></CardInset><TabPanel><DataTable /></TabPanel></Card>;`,
    `const c = <Card><CardBody><FilterBar><Input /></FilterBar><DataTable /></CardBody></Card>;`,
    // 筛选 / 切换不是 CardBody 的首个子节点
    `const c = <Card><CardHeader title="概览" /><CardBody><DescriptionList items={items} /><SegmentedToggle options={o} value={v} onChange={set} /></CardBody></Card>;`,
    // CardBody 为空或首个子节点是常规内容
    `const c = <Card><CardHeader title="概览" /><CardBody><p>说明</p></CardBody></Card>;`,
    `const c = <Card><CardHeader title="空" /><CardBody /></Card>;`,
    // allow:整文件放行
    {
      code: `const c = <Card><CardHeader title="旧卡" /><CardBody><FilterBar /></CardBody></Card>;`,
      filename: "app/legacy/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
    // 未登记的宿主包装名默认不报
    `const c = <Card><CardHeader title="跟进" /><CardBody><CustomBlock /><DataTable /></CardBody></Card>;`,
  ],
  invalid: [
    // CardBody 首子是 FilterBar / SegmentedToggle / FilterToggleChip:快筛引导进 filters,视图切换引导进 toolbar
    {
      code: `const c = <Card><CardHeader title="回款" /><CardBody><FilterBar /><DataTable /></CardBody></Card>;`,
      errors: [lonely("<FilterBar>", "CardBody", FILTER_TARGET)],
    },
    {
      code: `const c = <Card><CardHeader title="回款" /><CardBody><SegmentedToggle options={o} value={v} onChange={set} /><DataTable /></CardBody></Card>;`,
      errors: [lonely("<SegmentedToggle>", "CardBody", TOOLBAR_TARGET)],
    },
    {
      code: `const c = <Card><CardHeader title="回款" /><CardBody><FilterToggleChip label="逾期" pressed={p} onToggle={t} /><DataTable /></CardBody></Card>;`,
      errors: [lonely("<FilterToggleChip>", "CardBody", FILTER_TARGET)],
    },
    // CardInset 首子
    {
      code: `const c = <Card flush><CardHeader title="回款" /><CardInset><FilterBar /></CardInset><CardBody flush><DataTable /></CardBody></Card>;`,
      errors: [lonely("<FilterBar>", "CardInset", FILTER_TARGET)],
    },
    // 命名空间写法 & 条件分支 / Fragment 穿透
    {
      code: `const c = <Ui.Card><Ui.CardHeader title="回款" /><Ui.CardBody>{ready && <Ui.SegmentedToggle />}<DataTable /></Ui.CardBody></Ui.Card>;`,
      errors: [lonely("<SegmentedToggle>", "CardBody", TOOLBAR_TARGET)],
    },
    {
      code: `const c = <Card><CardHeader title="回款" /><CardBody><>{mode ? <FilterBar /> : <SegmentedToggle />}</><DataTable /></CardBody></Card>;`,
      errors: [lonely("<FilterBar>", "CardBody", FILTER_TARGET), lonely("<SegmentedToggle>", "CardBody", TOOLBAR_TARGET)],
    },
    // 默认名单已包含 ListFilterBar / MoneyModeToggle
    {
      code: `const c = <Card><CardHeader title="跟进" /><CardBody><ListFilterBar /><DataTable /></CardBody></Card>;`,
      errors: [lonely("<ListFilterBar>", "CardBody", FILTER_TARGET)],
    },
    {
      code: `const c = <Card flush><CardHeader title="账单" /><CardInset><MoneyModeToggle /></CardInset><CardBody flush><DataTable /></CardBody></Card>;`,
      errors: [lonely("<MoneyModeToggle>", "CardInset", TOOLBAR_TARGET)],
    },
    // 宿主额外包装名通过 extraComponents 追加
    {
      code: `const c = <Card><CardHeader title="拜访" /><CardBody><ViewToggle /><DataTable /></CardBody></Card>;`,
      options: [{ extraComponents: ["ViewToggle", "LineFilter"] }],
      errors: [lonely("<ViewToggle>", "CardBody", MIXED_TARGET)],
    },
  ],
});

tsTester.run("easy-ui/no-lonely-card-filter (ts)", noLonelyCardFilter, {
  valid: [
    `const c = <Card><CardHeader title="回款" toolbar={(<SegmentedToggle />) as ReactNode} /><CardBody><DataTable /></CardBody></Card>;`,
  ],
  invalid: [
    {
      code: `const c = <Card><CardHeader title="回款" /><CardBody>{(<FilterBar />) as ReactNode}<DataTable /></CardBody></Card>;`,
      errors: [lonely("<FilterBar>", "CardBody", FILTER_TARGET)],
    },
  ],
});
