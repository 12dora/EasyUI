/**
 * easy-ui/badge-usage 单测(eslint RuleTester,跑在 vitest 里)+ 共享判定(badge-usage-matcher.mjs)+ 接线。
 *
 * 徽标只表达状态、计数、异常:a 文字超过约 6 个汉字 / 14 个字母;b 块级元素里单独成行、紧跟标题当装饰;
 * c 非状态列的 render 里放徽标(数值列交给 no-badge-in-numeric-column);d 一行 / 一张卡片超过 3 枚;
 * g Delta 缺 caption;h antd Tag 带 color 当徽标用。属性(含角色、范围、标签、题型)一律不进徽标,没有例外。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import smells from "../../eslint.smells.config.mjs";
import repoConfig from "../../eslint.config.mjs";
import { TRACKED_RULES } from "../smells-core.mjs";
import { badgeUsage } from "./badge-usage.mjs";
import {
  badgeTextWeight,
  classifyBadge,
  DEFAULT_STATUS_KEYS,
  formatBadgeMessage,
  isAttributeColumn,
  isAttributeLabel,
  isBadgeTextTooLong,
  classifyMarker,
  isStatusLikeColumn,
  overflowFindings,
} from "./badge-usage-matcher.mjs";
import { BADGE_RULES, easyUiPlugin } from "./index.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const languageOptions = { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } };
const tester = new RuleTester({ languageOptions });
const tsTester = new RuleTester({ languageOptions: { ...languageOptions, parser: tsParser } });

const longText = (text) => ({ messageId: "longText", data: { text } });
const lonely = (name = "Badge") => ({ messageId: "lonely", data: { name } });
const afterHeading = (heading, name = "Badge") => ({ messageId: "afterHeading", data: { name, heading } });
const nonStatus = (column) => ({ messageId: "nonStatusColumn", data: { column } });
const tooMany = (scope, count) => ({ messageId: "tooMany", data: { scope, count } });
const removedTone = (tone, to) => ({ messageId: "removedTone", data: { tone, to } });
const attribute = (column) => ({ messageId: "attributeBadge", data: { column } });
const deltaBare = { messageId: "deltaBare", data: {} };
const antdTag = { messageId: "antdTag", data: {} };

tester.run("easy-ui/badge-usage", badgeUsage, {
  valid: [
    // 跟在文字旁的短状态词
    `const a = <p>合同 HT-118 <Badge tone="warning">待审批</Badge></p>;`,
    `const a = <div className="flex gap-2">客户回访 <Badge tone="success">已完成</Badge></div>;`,
    // 恰好 6 个汉字 / 14 个字母;日期里的数字按折算计
    `const a = <p>x <Badge>逾期三十天内</Badge></p>;`,
    `const a = <p>x <Badge>Pendingapprove</Badge></p>;`,
    `const a = <p>价格规则 <Badge>草稿 2026-10-13</Badge></p>;`,
    // 动态文字不判长度
    `const a = <p>x <Badge>{label}</Badge></p>;`,
    // 状态列 / statusColumn 预设 / 中文标题 / 数值列(另一条规则管)
    `const c = { title: "状态", dataIndex: "status", render: (v) => <StatusBadge status={v} labels={L} /> };`,
    `const c = { title: "审批", dataIndex: ["order", "approvalState"], render: (v) => <Badge>{v}</Badge> };`,
    `const c = { title: "风险等级", dataIndex: "x1", render: (v) => <Badge>{v}</Badge> };`,
    `const c = statusColumn({ title: "订单", dataIndex: "order", render: (v) => <Badge>{v}</Badge> }, opts);`,
    `const c = { title: "逾期", dataIndex: "overdueCount", align: "right", render: (v) => <Badge>{v}</Badge> };`,
    // 拿不到键名与标题的列不判
    `const c = { title: t("col"), render: (v) => <Badge>{v}</Badge> };`,
    // 徽标在属性槽里(Section badge=)、td 里、StatusBadge 紧跟标题都不算单独成行 / 装饰
    `const a = <Section title="x" badge={<Badge>已连接</Badge>} />;`,
    `const a = <tr><td><Badge>已启用</Badge></td></tr>;`,
    `const a = <div><h2>订单</h2><StatusBadge status={s} labels={L} /></div>;`,
    // 三元两支只显示一枚:三个位置 + 一个三元不算 4 枚
    `const a = <p>x <Badge>a</Badge><Badge>b</Badge>{ok ? <Badge>c</Badge> : <Badge>d</Badge>}</p>;`,
    // 测试 / 故事文件内置放行
    { code: `const a = <div><Badge>徽标单独成行的测试夹具文字</Badge></div>;`, filename: "app/x.test.tsx" },
    // allow 整文件放行
    { code: `const a = <div><Badge>x</Badge></div>;`, filename: "app/legacy/a.tsx", options: [{ allow: ["app/legacy/**"] }] },
    // 不盯的组件;不是从 antd 导入的 Tag(宿主自己的)不查
    `const a = <div><Tag>x</Tag></div>;`,
    `const a = <div><Tag color="blue">x</Tag></div>;`,
    // Delta 带 caption;有展开拿不到,不判;宿主自己的同名 Delta(没从本库导入)、命名空间写法不查
    `import { Delta } from "@easy-enterprise/ui"; const a = <Delta value={0.05} caption="较上月" />;`,
    `import { Delta } from "@easy-enterprise/ui"; const a = <Delta {...props} />;`,
    `const a = <Delta value={0.05} />;`,
    `import { Delta } from "./my-delta"; const a = <Delta value={0.05} />;`,
    `import * as Ui from "@easy-enterprise/ui"; const a = <Ui.Delta value={0.05} />;`,
    // Tag 有 {...props} 展开(closable 可能在里面)不判;命名空间写法不查
    `import { Tag } from "antd"; const a = <Tag color={c} {...props}>{label}</Tag>;`,
    `import * as antd from "antd"; const a = <antd.Tag color="blue">x</antd.Tag>;`,
    // antd Tag:输入框里可删除的标签(closable)、没有 color 的 Tag
    `import { Tag } from "antd"; const a = <Tag closable color="blue" onClose={f}>{label}</Tag>;`,
    `import { Tag } from "antd"; const a = <Tag>{label}</Tag>;`,
    `import { Tag as Chip } from "other"; const a = <Chip color="red">x</Chip>;`,
    // 描述列表:dd 里的值、紧跟 dt 的徽标都不算单独成行
    `const a = <dl><dt>状态</dt><dd><StatusBadge status={s} map={M} /></dd></dl>;`,
    `const a = <div className="grid"><dt>状态</dt><Badge>已启用</Badge></div>;`,
    // 列 render 里包一层块级元素:单元格就是上下文,不算单独成行
    `const c = { title: "状态", dataIndex: "status", render: (v) => <div className="flex"><StatusBadge status={v} map={M} /></div> };`,
    // 语义色调、defineStatusMap 的合法类别名(pending / progress / muted / none)、分类色 bond / plum
    `const a = <p>x <Badge tone={ok ? "success" : "info"}>已连接</Badge></p>;`,
    `const M = defineStatusMap({ a: { label: "待审", tone: "pending" }, b: { label: "进行", tone: "progress" }, c: { label: "停用", tone: "muted" }, d: { label: "正常", tone: "none" } });`,
    `const a = <p>第 3 题 <Badge variant="category" tone="bond">单选</Badge></p>;`,
    // ListRow 圆点用同一套语义名;其他 kind 的 tone、非 ListRow 的 leading、只含 bond 的分类色表不查
    `const a = <ListRow leading={{ kind: "dot", tone: "warning" }} title="x" />;`,
    `const a = <ListRow leading={{ kind: "icon", tone: "pending" }} title="x" />;`,
    `const a = <Other leading={{ kind: "dot", tone: "pending" }} />;`,
    `const CATEGORY_TONE = { single: "bond", multi: "plum" };`,
    `const ONLY_BOND_TONE = { a: "bond" };`,
    // 名字只是以 tone / stone 结尾、不在驼峰 / 下划线边界上：不是色调表
    `const milestones = { a: "pending", b: "faint" };`,
    `const keystone = { a: "amber" };`,
    // 同文件常量里已经是语义名;追不到的 tone 不报
    `const t = ok ? "success" : "warning"; const a = <p>x <Badge tone={t}>已连接</Badge></p>;`,
    `const a = <p>x <Badge tone={props.tone}>已连接</Badge></p>;`,
    // 状态列、StatusBadge 不查属性
    `const c = statusColumn({ title: "类型", dataIndex: "kind", render: (v) => <Badge>{v}</Badge> }, opts);`,
    `const c = { title: "来源类型", dataIndex: "sourceStatus", render: (v) => <StatusBadge status={v} map={M} /> };`,
    // 动态 tone、别的组件的 tone
    `const a = <p>x <Badge tone={tone}>已连接</Badge></p>;`,
    `const a = <p>x <Tag tone="amber">已连接</Tag></p>;`,
    // 非属性的字段
    `const a = <Field label="负责人"><Badge variant="category" tone="plum">华东</Badge></Field>;`,
    `const a = <p>来源 <Badge variant="category" tone="plum">华东</Badge></p>;`,
    // 属性用文字；属性列里没有分类徽标
    `const c = { title: "来源", dataIndex: "source", render: (v) => <span className="text-ink-soft">{v}</span> };`,
    // 一张卡片里的表格:各列 render 的徽标按行算,不累加到卡片上
    `const a = <Card><Table columns={[
      { title: "状态", dataIndex: "status", render: (v) => <StatusBadge status={v} map={M} /> },
      { title: "审批", dataIndex: "approval", render: (v) => <Badge>{v}</Badge> },
      { title: "风险", dataIndex: "risk", render: (v) => <Badge>{v}</Badge> },
      { title: "预警", dataIndex: "alert", render: (v) => <Badge>{v}</Badge> },
    ]} /></Card>;`,
  ],
  invalid: [
    { code: `const a = <p>说明 <Badge tone="danger">逾期三十天以上未回款</Badge></p>;`, errors: [longText("逾期三十天以上未回款")] },
    { code: `const a = <p>x <Badge>Waiting for approval</Badge></p>;`, errors: [longText("Waiting for approval")] },
    { code: `const a = <p>x <StatusBadge status={s} labels={{ a: "好", b: "等待财务主管最终审批" }} /></p>;`, errors: [longText("等待财务主管最终审批")] },
    {
      code: `const M = defineStatusMap({ draft: { label: "草稿", tone: "muted" }, wait: { label: "等待财务主管最终审批", tone: "warning" } });`,
      errors: [longText("等待财务主管最终审批")],
    },
    // 单独成行(含条件渲染)、ul/li 里一排分类标签
    { code: `const a = <div className="mt-2"><Badge>新</Badge></div>;`, errors: [lonely()] },
    { code: `const a = <p>{ok && <Badge>新</Badge>}</p>;`, errors: [lonely()] },
    { code: `const a = <li><Ui.Badge>标签</Ui.Badge></li>;`, errors: [lonely()] },
    { code: `const a = <div><StatusBadge status={s} labels={L} /></div>;`, errors: [lonely("StatusBadge")] },
    // 紧跟标题当装饰
    { code: `const a = <div><h2>华东区</h2><Badge tone="info">重点</Badge></div>;`, errors: [afterHeading("h2")] },
    // 非状态列
    { code: `const c = { title: "客户", dataIndex: "customerName", render: (v) => <Badge>{v}</Badge> };`, errors: [nonStatus("客户")] },
    { code: `const c = { key: "region", render(v) { return <Badge>{v}</Badge>; } };`, errors: [nonStatus("region")] },
    // 一行 4 枚;一张卡片里分散的 4 枚
    {
      code: `const a = <p>x <Badge>a</Badge><Badge>b</Badge><Badge>c</Badge><Badge>d</Badge></p>;`,
      errors: [tooMany("行", 4)],
    },
    {
      code: `const a = <Card><p>x <Badge>a</Badge></p><p>y <Badge>b</Badge></p><p>z <Badge>c</Badge></p><p>w <Badge>d</Badge></p></Card>;`,
      errors: [tooMany("卡片", 4)],
    },
    // 已删除的旧色调名：属性字面量、三元 / 逻辑表达式、子路径别名、EnterpriseDependencyCard 的 statusTone
    { code: `const a = <p>x <Badge tone="amber">已连接</Badge></p>;`, errors: [removedTone("amber", "info")] },
    { code: `const a = <p>x <Badge tone={'evergreen'}>已连接</Badge></p>;`, errors: [removedTone("evergreen", "success")] },
    {
      code: `const a = <p>x <Badge tone={ok ? "evergreen" : "faint"}>已连接</Badge></p>;`,
      errors: [removedTone("evergreen", "success"), removedTone("faint", "muted")],
    },
    { code: `const a = <p>x <Ui.Badge tone={(f && "pending") || "ink"}>置顶</Ui.Badge></p>;`, errors: [removedTone("pending", "warning"), removedTone("ink", "action")] },
    { code: `const a = <p>x <Badge tone="signal">失败</Badge></p>;`, errors: [removedTone("signal", "danger")] },
    { code: `const a = <p>x <Badge tone="bond">进行中</Badge></p>;`, errors: [removedTone("bond", "progress")] },
    // ListRow 圆点：pending / signal / evergreen / accent 改成语义名(含三元)
    { code: `const a = <ListRow leading={{ kind: "dot", tone: "pending" }} title="x" />;`, errors: [removedTone("pending", "warning")] },
    {
      code: `const a = <ListRow leading={ok ? { kind: "dot", tone: "signal" } : { kind: "dot", tone: bad ? "evergreen" : "accent" }} title="x" />;`,
      errors: [removedTone("signal", "danger"), removedTone("evergreen", "success"), removedTone("accent", "action")],
    },
    { code: `const DOT_TONE = { a: "pending", b: "neutral" };`, errors: [removedTone("pending", "warning")] },
    { code: `const a = <EnterpriseDependencyCard statusTone="pending" name="x" />;`, errors: [removedTone("pending", "warning")] },
    { code: `const a = <p>x <Pill tone="amber">已连接</Pill></p>;`, options: [{ components: ["Pill"] }], errors: [removedTone("amber", "info")] },
    // 类型写松的色调表：名字像色调表且含 amber / faint / ink，整张表按徽标色调查
    {
      code: `const STATUS_TONE = { queued: "faint", sent: "amber", failed: "signal" };`,
      errors: [removedTone("faint", "muted"), removedTone("amber", "info"), removedTone("signal", "danger")],
    },
    // 同文件常量(标识符 / 对象下标)里的旧名;常量自己不重复报
    {
      code: `const t = ok ? "evergreen" : "x"; const a = <p>a <Badge tone={t}>已连接</Badge></p>;`,
      errors: [removedTone("evergreen", "success")],
    },
    {
      code: `const LABEL = { a: "amber", b: "info" }; const a = <p>a <Badge tone={LABEL[k]}>已连接</Badge></p>;`,
      errors: [removedTone("amber", "info")],
    },
    // 分类徽标显示属性：属性列(键名 / 标题)、字段标签(label= / 冒号文字 / dt / 单元格)
    {
      code: `const c = { title: "来源", dataIndex: "source", render: (v) => <Badge variant="category" tone="plum">{v}</Badge> };`,
      errors: [attribute("来源")],
    },
    { code: `const c = { dataIndex: "contactType", render: (v) => <Badge variant="category" tone="bond">{v}</Badge> };`, errors: [attribute("contactType")] },
    { code: `const c = { title: "Customer type", key: "x1", render: (v) => <Badge variant="category" tone="plum">{v}</Badge> };`, errors: [attribute("Customer type")] },
    { code: `const c = { title: "客户类型", key: "x1", render: (v) => <Badge variant="category" tone="plum">{v}</Badge> };`, errors: [attribute("客户类型")] },
    // 不要求 variant="category":状态色调写法的属性徽标、自封装组件同样报
    {
      code: `const c = { title: "来源", dataIndex: "source", render: (v) => <Badge tone={v === "a" ? "info" : "neutral"}>{v}</Badge> };`,
      errors: [attribute("来源")],
    },
    { code: `const c = { dataIndex: "sourceKind", render: (v) => <Badge>{v}</Badge> };`, errors: [attribute("sourceKind")] },
    { code: `const a = <Field label="类型"><Badge tone="success">原料</Badge></Field>;`, errors: [attribute("类型")] },
    { code: `const a = <p>来源： <SourceBadge>线上</SourceBadge></p>;`, options: [{ components: ["SourceBadge"] }], errors: [attribute("来源")] },
    { code: `const a = <Field label="种类"><Badge variant="category" tone="plum">原料</Badge></Field>;`, errors: [attribute("种类")] },
    { code: `const a = <p>来源： <Badge variant="category" tone="plum">线上</Badge></p>;`, errors: [attribute("来源")] },
    { code: `const a = <dl><dt>类型</dt><dd><Badge variant="category" tone="plum">原料</Badge></dd></dl>;`, errors: [attribute("类型")] },
    { code: `const a = <tr><th>Channel</th><td><Badge variant="category" tone="plum">web</Badge></td></tr>;`, errors: [attribute("Channel")] },
    // 角色 / 范围 / 标签 / 题型也是属性(没有题型例外):标题、键名、字段标签
    { code: `const c = { title: "题型", dataIndex: "questionKind", render: (v) => <Badge variant="category" tone="plum">{v}</Badge> };`, errors: [attribute("题型")] },
    { code: `const a = <Field label="题型"><Badge variant="category" tone="plum">多选</Badge></Field>;`, errors: [attribute("题型")] },
    { code: `const c = { title: "数据范围", key: "x1", render: (v) => <Badge tone="neutral">{v}</Badge> };`, errors: [attribute("数据范围")] },
    { code: `const c = { title: "角色", dataIndex: "x", render: (v) => <Badge>{v}</Badge> };`, errors: [attribute("角色")] },
    { code: `const c = { dataIndex: "userRole", render: (v) => <Badge>{v}</Badge> };`, errors: [attribute("userRole")] },
    { code: `const c = { dataIndex: "grantScope", render: (v) => <Badge>{v}</Badge> };`, errors: [attribute("grantScope")] },
    { code: `const c = { title: "标签", key: "x", render: (v) => <Badge>{v}</Badge> };`, errors: [attribute("标签")] },
    { code: `const c = { dataIndex: "tag", render: (v) => <Badge>{v}</Badge> };`, errors: [attribute("tag")] },
    // Delta 缺 caption
    { code: `import { Delta } from "@easy-enterprise/ui"; const a = <Delta value={0.05} />;`, errors: [deltaBare] },
    { code: `import { Delta as Change } from "@easy-enterprise/ui/primitives"; const a = <StatCard delta={<Change value={0.05} invert />} />;`, errors: [deltaBare] },
    // antd Tag 带 color 当徽标
    { code: `import { Tag } from "antd"; const a = <Tag color="blue">管理员</Tag>;`, errors: [antdTag] },
    { code: `import { Tag as Chip } from "antd"; const a = <Chip color={ok ? "green" : "red"}>x</Chip>;`, errors: [antdTag] },
    // components / statusKeys 选项
    { code: `const a = <div><Pill>x</Pill></div>;`, options: [{ components: ["Pill"] }], errors: [lonely("Pill")] },
    {
      code: `const c = { title: "x", dataIndex: "status", render: (v) => <Badge>{v}</Badge> };`,
      options: [{ statusKeys: "(phase)$" }],
      errors: [nonStatus("x")],
    },
  ],
});

tsTester.run("easy-ui/badge-usage (typescript)", badgeUsage, {
  valid: [`const c: Column<T> = { title: "状态", dataIndex: "status" as const, render: (v: string) => <StatusBadge status={v} map={M} /> };`],
  invalid: [
    // 注解为 BadgeTone / ListDotTone 的标量(含三元)与对象
    { code: `const t: BadgeTone = ok ? "pending" : "faint";`, errors: [removedTone("pending", "warning"), removedTone("faint", "muted")] },
    { code: `const t: ListDotTone = "signal";`, errors: [removedTone("signal", "danger")] },
    { code: `const t: Record<string, BadgeTone> = { a: "ink" };`, errors: [removedTone("ink", "action")] },
    { code: `const c: Column<T> = { title: "负责人", dataIndex: "owner" as const, render: (v: string) => <Badge>{v}</Badge> };`, errors: [nonStatus("负责人")] },
    { code: `const a = <div><Badge tone={"warning" as const}>待</Badge></div>;`, errors: [lonely()] },
  ],
});

describe("badge-usage 共享判定", () => {
  it("文字长度:汉字记 1,字母数字折算 6/14,标点空白不计", () => {
    expect(badgeTextWeight("已通过")).toBe(3);
    expect(isBadgeTextTooLong("逾期三十天内")).toBe(false);
    expect(isBadgeTextTooLong("逾期三十天以上")).toBe(true);
    expect(isBadgeTextTooLong("abcdefghijklmn")).toBe(false);
    expect(isBadgeTextTooLong("abcdefghijklmno")).toBe(true);
    expect(isBadgeTextTooLong("— · ,。!")).toBe(false);
  });

  it("状态列:键名末尾 / 标题关键词 / statusColumn;拿不到键名与标题返回 null", () => {
    const pattern = new RegExp(DEFAULT_STATUS_KEYS, "i");
    for (const key of ["status", "orderStatus", "approvalState", "phase", "result", "riskLevel", "isActive", "overdue"]) expect(pattern.test(key)).toBe(true);
    for (const key of ["customerName", "region", "owner", "statusText"]) expect(pattern.test(key)).toBe(false);
    expect(isStatusLikeColumn({ title: "审批进度" })).toBe(true);
    expect(isStatusLikeColumn({ factory: "statusColumn" })).toBe(true);
    expect(isStatusLikeColumn({ key: "owner", title: "负责人" })).toBe(false);
    expect(isStatusLikeColumn({})).toBe(null);
  });

  it("属性判定:标题 / 字段标签末尾是来源、类型这类;标题优先于键名;题型也是属性(没有例外),状态类不算", () => {
    for (const text of ["来源", "来源：", "客户类型", "种类", "渠道", "Channel", "Customer type", "source:"]) expect(isAttributeLabel(text), text).toBe(true);
    for (const text of ["题型", "角色", "数据范围", "标签", "Role", "Scope", "Tag"]) expect(isAttributeLabel(text), text).toBe(true);
    for (const text of ["状态", "来源状态", "负责人", "Prototype", "题量", null]) expect(isAttributeLabel(text), String(text)).toBe(false);
    expect(isAttributeColumn({ title: "题型", key: "x1" })).toBe(true);
    expect(isAttributeColumn({ title: "负责人", key: "ownerKind" })).toBe(false);
    expect(isAttributeColumn({ key: "grantScope" })).toBe(true);
    expect(isAttributeColumn({ title: "来源", key: "x1" })).toBe(true);
    expect(isAttributeColumn({ key: "contactType" })).toBe(true);
    expect(isAttributeColumn({ key: "owner" })).toBe(false);
  });

  it("单枚判定与分组上限可脱离语法树使用(doctor 用同一份)", () => {
    const findings = classifyBadge({ name: "Badge", texts: ["很长很长的说明文字"], parentTag: "div", onlyChild: true, prevSiblingTag: null, column: null });
    expect(findings.map((finding) => finding.messageId)).toEqual(["longText", "lonely"]);
    const row = {};
    const entries = [1, 2, 3, 4, 5].map((n) => ({ n, rowKey: row, cardKey: null }));
    const overflow = overflowFindings(entries);
    expect(overflow).toHaveLength(1);
    expect(overflow[0].entry.n).toBe(4);
    expect(formatBadgeMessage("tooMany", overflow[0].data)).toContain("5 枚");
  });

  it("标记判定:Delta 缺 caption(展开不判)、antd Tag 带 color 且非 closable", () => {
    const delta = (attrs, spread = false, fromLibrary = true) =>
      classifyMarker({ name: "Delta", attrs: new Set(attrs), spread, fromAntd: false, fromLibrary });
    expect(delta(["value"]).map((finding) => finding.messageId)).toEqual(["deltaBare"]);
    expect(delta(["value", "caption"])).toEqual([]);
    expect(delta(["value"], true)).toEqual([]);
    expect(delta(["value"], false, false)).toEqual([]);
    const tag = (attrs, fromAntd = true, spread = false) => classifyMarker({ name: "Tag", attrs: new Set(attrs), spread, fromAntd, fromLibrary: false });
    expect(tag(["color"]).map((finding) => finding.messageId)).toEqual(["antdTag"]);
    expect(tag(["color", "closable"])).toEqual([]);
    expect(tag([])).toEqual([]);
    expect(tag(["color"], false)).toEqual([]);
    expect(tag(["color"], true, true)).toEqual([]);
    expect(formatBadgeMessage("deltaBare", {})).toContain("caption");
  });

  it("statusKeys 不是合法正则时给出可读报错", () => {
    const context = { options: [{ statusKeys: "(" }], filename: "app/t.tsx", cwd: "/repo" };
    expect(() => badgeUsage.create(context)).toThrow(/statusKeys 不是合法正则/);
  });
});

describe("badge-usage 接线", () => {
  it("BADGE_RULES 指向插件里真实存在的规则", () => {
    expect(BADGE_RULES).toEqual(["easy-ui/badge-usage"]);
    expect(easyUiPlugin.rules).toHaveProperty("badge-usage");
  });

  it("共享片段在宿主 .tsx 上开启(error),坏味道门禁按条数统计", () => {
    const block = smells.find((entry) => entry.name === "easyui/smells/badge");
    expect(block?.files).toEqual(["**/*.{tsx,jsx}"]);
    expect(block?.rules).toEqual({ "easy-ui/badge-usage": "error" });
    expect(TRACKED_RULES).toContain("easy-ui/badge-usage");
  });

  it("EasyUI 自己的 src 上关掉", () => {
    const own = repoConfig.find((entry) => entry.name === "easyui/own-src-builds-surfaces");
    expect(own?.rules?.["easy-ui/badge-usage"]).toBe("off");
  });
});
