/**
 * easy-ui 表格类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * no-badge-in-numeric-column:列对象(有 title / dataIndex / key 且有 render)满足 align:"right"、
 * moneyColumn / quantityColumn / numericColumn 的第一个实参、或键名命中 numericKeys 之一,render 函数体里的
 * Badge / StatusBadge / components 选项里的 JSX 元素必报;非数值列、引用外部 render、
 * 不是列的对象不报;allow / components / numericKeys 选项生效。
 *
 * no-hand-built-actions-column:`key` / `dataIndex` 像操作列(action(s) / op(s) / operation(s))且带 render 的手写列必报(.ts 也管,测试文件缺省放行);
 * row-action-emphasis:没写 variant 的 Button 按缺省(outline / iconOnly 为 ghost)算;列 render(含表格 `actions={{ title, render }}`、`actionsColumn` 实参)与 `ListRow` 的 `actions` / `below` 里,
 * `<Button variant>` 的静态取值不是 link / ghost-danger 必报(三元各分支都看);浮层 / 表单底栏里的、别处的、动态取值不报;components / allow 生效。
 *
 * no-cell-padding-style:onCell / onHeaderCell 返回的 style(对象字面量或同文件 const)里的水平 padding 必报,
 * 含块体 return、条件式、同文件帮手函数一层;垂直 padding、别的属性名、追不到的写法不报;allow 生效。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { TABLE_COLUMN_RULES, TABLE_JSX_RULES, TABLE_RULES, easyUiPlugin } from "./index.mjs";
import { DEFAULT_NUMERIC_KEYS, noBadgeInNumericColumn } from "./no-badge-in-numeric-column.mjs";
import { noCellPaddingStyle } from "./no-cell-padding-style.mjs";
import { noHandBuiltActionsColumn } from "./no-hand-built-actions-column.mjs";
import { rowActionEmphasis } from "./row-action-emphasis.mjs";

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

const badge = (name) => ({ messageId: "badgeInNumeric", data: { name } });

tester.run("easy-ui/no-badge-in-numeric-column", noBadgeInNumericColumn, {
  valid: [
    // 数值列只放数字
    `const c = { title: "逾期", dataIndex: "overdueCount", align: "right", render: (_, t) => <span>{t.overdueCount}</span> };`,
    // 非数值列(左对齐、键名不像数值)里的 Badge 是正当的状态列
    `const c = { title: "状态", dataIndex: "status", render: (v) => <StatusBadge status={v} /> };`,
    `const c = { title: "状态", dataIndex: "status", align: "left", render: (v) => <Badge>{v}</Badge> };`,
    // 键名只在末尾匹配:accountName 不是 count 结尾
    `const c = { title: "账户", dataIndex: "accountName", render: (v) => <Badge>{v}</Badge> };`,
    // account / bankAccount 以 "count" 结尾,但是账户而不是计数
    `const c = { title: "账户", dataIndex: "account", render: (v) => <Badge>{v}</Badge> };`,
    `const c = { title: "银行账户", dataIndex: "bankAccount", render: (v) => <Badge>{v}</Badge> };`,
    `const c = { title: "账户", dataIndex: ["user", "subAccount"], render: (v) => <Badge>{v}</Badge> };`,
    // 不像列:没有 title / dataIndex / key
    `const c = { align: "right", render: () => <Badge>x</Badge> };`,
    // 不像列:没有 render
    `const c = { title: "数量", dataIndex: "qty", align: "right" };`,
    // render 引用别处的函数,追不到,放行
    `const c = { title: "数量", dataIndex: "qty", render: renderQty };`,
    // 数值列的 render 之外的 Badge 不管(同一个对象的其它属性)
    `const c = { title: "数量", dataIndex: "qty", align: "right", render: (v) => v, header: <Badge>x</Badge> };`,
    // 普通 JSX 里的 Badge 不管
    `const el = <Badge tone="neutral">新</Badge>;`,
    // 其它函数的第一个实参不是数值列预设
    `const c = textColumn({ title: "备注", render: () => <Badge>x</Badge> });`,
    // moneyColumn 的第二个实参不算
    `const c = moneyColumn(base, { title: "x", render: () => <Badge>x</Badge> });`,
    // 计算键拿不到名字
    `const c = { title: "x", [k]: "qty", render: () => <Badge>x</Badge> };`,
    // 带插值的模板串不判定
    "const c = { title: \"x\", dataIndex: `${prefix}Count`, render: () => <Badge>x</Badge> };",
    // 别的组件名
    `const c = { title: "数量", dataIndex: "qty", render: () => <Tag>x</Tag> };`,
    // allow:整文件放行
    {
      code: `const c = { title: "逾期", align: "right", render: () => <Badge>1</Badge> };`,
      filename: "app/legacy/table.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
    // numericKeys 替换默认:count 不再算数值键
    {
      code: `const c = { title: "x", dataIndex: "overdueCount", render: () => <Badge>1</Badge> };`,
      options: [{ numericKeys: "(kg)$" }],
    },
  ],
  invalid: [
    // 右对齐数值列里放 Badge
    {
      code: `
        const columns = [
          {
            title: "逾期",
            dataIndex: "overdueCount",
            align: "right",
            width: 72,
            render: (_, task) => <Badge tone="info">{task.overdueCount}</Badge>,
          },
        ];`,
      errors: [badge("Badge")],
    },
    // align: "right" 单独成立,键名不像数值
    { code: `const c = { title: "进度", align: "right", render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: `const c = { key: "x", align: 'right', render: (v) => <StatusBadge status={v} /> };`, errors: [badge("StatusBadge")] },
    // 键名命中默认 numericKeys(dataIndex / key,大小写不敏感)
    { code: `const c = { title: "金额", dataIndex: "totalAmount", render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: `const c = { dataIndex: "headcount", render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: `const c = { key: "qty", render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: `const c = { key: "Unit_Price", render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: `const c = { dataIndex: ["stats", "overdueCount"], render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: `const c = { "dataIndex": "hours", render: (v) => <Badge>{v}</Badge> };`, errors: [badge("Badge")] },
    { code: "const c = { dataIndex: `score`, render: (v) => <Badge>{v}</Badge> };", errors: [badge("Badge")] },
    // 列预设的第一个实参
    { code: `const c = moneyColumn({ title: "合计", render: (v) => <Badge>{v}</Badge> });`, errors: [badge("Badge")] },
    { code: `const c = quantityColumn({ key: "x", render: (v) => <StatusBadge status={v} /> });`, errors: [badge("StatusBadge")] },
    { code: `const c = numericColumn({ title: "增长", render: () => <Badge count={1} /> });`, errors: [badge("Badge")] },
    { code: `const c = metricColumn({ title: "正确率" }, { pick: (r) => r.acc }); const d = metricColumn({ title: "准确", render: () => <Badge count={1} /> });`, errors: [badge("Badge")] },
    { code: `const c = cols.moneyColumn({ title: "合计", render: (v) => <Badge>{v}</Badge> });`, errors: [badge("Badge")] },
    // render 的写法:方法简写、function 表达式、块体 return、条件渲染、嵌套元素、命名空间
    { code: `const c = { title: "x", align: "right", render(v) { return <Badge>{v}</Badge>; } };`, errors: [badge("Badge")] },
    { code: `const c = { title: "x", align: "right", render: function (v) { return <Badge>{v}</Badge>; } };`, errors: [badge("Badge")] },
    { code: `const c = { title: "x", align: "right", render: (v) => (v > 0 ? <Badge>{v}</Badge> : "-") };`, errors: [badge("Badge")] },
    { code: `const c = { title: "x", align: "right", render: (v) => <div><span><Badge>{v}</Badge></span></div> };`, errors: [badge("Badge")] },
    { code: `const c = { title: "x", align: "right", render: (v) => <Ui.Badge>{v}</Ui.Badge> };`, errors: [badge("Badge")] },
    // render 里面的回调(.map)也算函数体内
    {
      code: `const c = { title: "x", align: "right", render: (v) => v.map((i) => <Badge key={i}>{i}</Badge>) };`,
      errors: [badge("Badge")],
    },
    // 同一个 render 里多个 Badge 各报各的
    {
      code: `const c = { title: "x", align: "right", render: (v) => <><Badge>{v}</Badge><StatusBadge status={v} /></> };`,
      errors: [badge("Badge"), badge("StatusBadge")],
    },
    // 同一数组里只有数值列报
    {
      code: `
        const columns = [
          { title: "状态", dataIndex: "status", render: (v) => <StatusBadge status={v} /> },
          { title: "数量", dataIndex: "qty", render: (v) => <Badge>{v}</Badge> },
        ];`,
      errors: [badge("Badge")],
    },
    // components 选项:追加要盯的组件,默认的仍然生效
    {
      code: `const c = { title: "x", align: "right", render: (v) => <Pill>{v}</Pill> };`,
      options: [{ components: ["Pill"] }],
      errors: [badge("Pill")],
    },
    {
      code: `const c = { title: "x", align: "right", render: (v) => <Badge>{v}</Badge> };`,
      options: [{ components: ["Pill"] }],
      errors: [badge("Badge")],
    },
    // numericKeys 选项:自定义正则替换默认
    {
      code: `const c = { title: "x", dataIndex: "weightKg", render: (v) => <Badge>{v}</Badge> };`,
      options: [{ numericKeys: "kg$" }],
      errors: [badge("Badge")],
    },
    // allow 只放行匹配的文件
    {
      code: `const c = { title: "x", align: "right", render: (v) => <Badge>{v}</Badge> };`,
      filename: "app/new/table.tsx",
      options: [{ allow: ["app/legacy/**"] }],
      errors: [badge("Badge")],
    },
  ],
});

tsTester.run("easy-ui/no-badge-in-numeric-column (typescript)", noBadgeInNumericColumn, {
  valid: [`const c: Column<Task> = { title: "状态", dataIndex: "status", render: (v: string) => <StatusBadge status={v} /> };`],
  invalid: [
    {
      code: `const c: Column<Task> = { title: "逾期", dataIndex: "overdueCount", align: "right", render: (_: unknown, t: Task) => <Badge>{t.overdueCount}</Badge> };`,
      errors: [badge("Badge")],
    },
    {
      code: `const c = { title: "x", align: "right" as const, render: (v: number) => <Badge>{v}</Badge> };`,
      errors: [badge("Badge")],
    },
    {
      code: `const c = { title: "x", dataIndex: "qty" as const, render: (v: number) => <Badge>{v}</Badge> };`,
      errors: [badge("Badge")],
    },
  ],
});

const pad = (name) => ({ messageId: "cellPadding", data: { name } });

tester.run("easy-ui/no-cell-padding-style", noCellPaddingStyle, {
  valid: [
    // 垂直内边距、别的样式不管
    `const c = { title: "x", onCell: () => ({ style: { paddingBlock: 2, color: "red" } }) };`,
    `const c = { title: "x", onHeaderCell: () => ({ className: "px-1" }) };`,
    // 不是 onCell / onHeaderCell
    `const c = { title: "x", onRow: () => ({ style: { paddingInline: 2 } }) };`,
    `const s = { style: { paddingInline: 2 } };`,
    // 追不到:跨文件帮手函数、计算键
    `const c = { title: "x", onCell: (row) => importedShade(row) };`,
    `const c = { title: "x", onCell: () => ({ style: { [k]: 2 } }) };`,
    // 嵌套函数里的 return 不算 onCell 的返回值
    `const c = { title: "x", onCell: () => { const f = () => ({ style: { paddingInline: 2 } }); return { className: "a" }; } };`,
    {
      code: `const c = { title: "x", onCell: () => ({ style: { paddingInline: 2 } }) };`,
      filename: "app/legacy/matrix.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
  ],
  invalid: [
    // 反例:在 onCell 中返回水平 padding
    { code: `const c = { title: "x", onCell: () => ({ style: { paddingInline: 2 } }) };`, errors: [pad("paddingInline")] },
    { code: `const compact = { onHeaderCell: () => ({ style: { paddingInline: CELL_PADDING } }) };`, errors: [pad("paddingInline")] },
    { code: `const c = { onCell: () => ({ style: { padding: "0 2px", paddingLeft: 1 } }) };`, errors: [pad("padding"), pad("paddingLeft")] },
    { code: `const c = { onCell(row) { return { style: { paddingInlineStart: 0 } }; } };`, errors: [pad("paddingInlineStart")] },
    { code: `const c = { onCell: (row) => (row.x ? { style: { paddingRight: 1 } } : {}) };`, errors: [pad("paddingRight")] },
    // style 是同文件 const;onCell 与 onHeaderCell 共用只报一次
    { code: `const S = { paddingInline: 2 }; const c = { onCell: () => ({ style: S }), onHeaderCell: () => ({ style: S }) };`, errors: [pad("paddingInline")] },
    // 同文件帮手函数
    {
      code: `const shade = (row, solid) => ({ className: solid ? "a" : "b", style: { paddingInline: 2 } }); const c = { onCell: (row) => shade(row, true) };`,
      errors: [pad("paddingInline")],
    },
    { code: `function cellProps() { return { style: { paddingInlineEnd: 2 } }; } const c = { onCell: cellProps };`, errors: [pad("paddingInlineEnd")] },
    // 返回同文件 const 对象(表格帮手常见写法)
    { code: `const COMPACT_CELL = { style: { paddingInline: 2 } }; const c = { onCell: () => COMPACT_CELL };`, errors: [pad("paddingInline")] },
    { code: `const COMPACT_CELL = { style: { paddingLeft: 2 } }; const c = { onCell(row) { return row.x ? COMPACT_CELL : {}; } };`, errors: [pad("paddingLeft")] },
    // style 值是条件式 / 逻辑式
    { code: `const c = { onCell: () => ({ style: dense ? { paddingInline: 2 } : undefined }) };`, errors: [pad("paddingInline")] },
    { code: `const S = { paddingRight: 0 }; const c = { onCell: () => ({ style: dense && S }) };`, errors: [pad("paddingRight")] },
  ],
});

tsTester.run("easy-ui/no-cell-padding-style (typescript)", noCellPaddingStyle, {
  valid: [`const c: Column<Row> = { title: "x", onCell: (): CellProps => ({ className: "a" }) };`],
  invalid: [
    { code: `const c = { onHeaderCell: () => ({ style: { paddingInline: 2 } }) } as const;`, errors: [pad("paddingInline")] },
    { code: `const c: Column<Row> = { onCell: () => ({ style: { paddingInline: 2 } satisfies CSSProperties }) };`, errors: [pad("paddingInline")] },
    // 先去掉断言再认标识符
    { code: `const S = { paddingInline: 2 }; const c = { onCell: () => ({ style: S as CSSProperties }) };`, errors: [pad("paddingInline")] },
    {
      code: `const cellProps = () => ({ style: { paddingInline: 2 } }); const c = { onCell: cellProps as Column<Row>["onCell"] };`,
      errors: [pad("paddingInline")],
    },
    { code: `const COMPACT = { style: { padding: 0 } } as const; const c = { onCell: () => COMPACT };`, errors: [pad("padding")] },
  ],
});

const emphasis = (variant, name = "Button") => ({ messageId: "rowEmphasis", data: { name, variant } });
const handBuilt = { messageId: "handBuiltActions" };

tsTester.run("easy-ui/no-hand-built-actions-column", noHandBuiltActionsColumn, {
  valid: [
    // 库生成的操作列 / 不带 render / 别的键
    `const c = actionsColumn({ title: "操作" }, { items: (row) => [{ key: "a", label: "审核" }] });`,
    `const a = { key: "actions", label: "更多" };`,
    `const c = { key: "status", dataIndex: "actions_count", render: (v) => v };`,
    `const c = { key: "operator", render: (v) => v };`,
    // 测试文件缺省放行(夹具手搭列)
    { code: `const c = { key: "actions", render: () => null };`, filename: "src/orders/table.test.tsx" },
    // allow
    { code: `const c = { key: "actions", render: () => null };`, filename: "legacy/cols.ts", options: [{ allow: ["legacy/**"] }] },
  ],
  invalid: [
    // 格子交给宿主组件(JSX 规则看不见里面的按钮)也报;.ts 列文件同样管
    { code: `const c = { title: "操作", dataIndex: "actions", render: renderOps };`, filename: "app/orders/columns.ts", errors: [handBuilt] },
    { code: `const c = { title: "操作", key: "action", render: (_: unknown, row: Row) => renderCell(row) };`, filename: "app/customers/columns.ts", errors: [handBuilt] },
    { code: `const c = { title: "操作", key: "ops", render: renderOps };`, errors: [handBuilt] },
    { code: `const c = { title: "操作", key: "Operations" as const, render: renderOps };`, errors: [handBuilt] },
    { code: `const c = { title: "操作", key: \`op\`, render: renderOps };`, errors: [handBuilt] },
  ],
});

tester.run("easy-ui/row-action-emphasis", rowActionEmphasis, {
  valid: [
    // 行动作是文字链接 / 删除
    `const c = { title: "操作", key: "ops", render: (_, r) => <><Button variant="link" size="xs">查看</Button><Button variant="ghost-danger" size="xs">删除</Button></> };`,
    `<ClientTable actions={{ title: "操作", render: (r) => <Button variant="link" size="xs">审核</Button> }} />;`,
    `actionsColumn({ title: "操作", render: () => <Button variant="link">查看</Button> });`,
    // 行内链接 / 动态取值追不到
    `const c = { title: "名称", render: (v) => <Button variant="link" inline>{v}</Button> };`,
    `const c = { title: "操作", render: (_, r) => <Button variant={r.kind}>办理</Button> };`,
    // 行里点开的对话框 / 侧滑底栏照常有主按钮
    `const c = { title: "操作", render: () => <Dialog footer={<Button variant="primary">保存</Button>} /> };`,
    `<ListRow title="x" below={<FormSlideOver><Button variant="primary">提交</Button></FormSlideOver>} />;`,
    `<ListRow title="x" below={<FormFooter><Button variant="primary">提交</Button></FormFooter>} />;`,
    // 别处:对话框底栏、页头、卡片标题带、工具条
    `<DialogFooter><Button variant="primary">确定</Button></DialogFooter>;`,
    `<PageHeader title="客户" actions={<Button variant="primary">新建</Button>} />;`,
    `<Toolbar><Button variant="outline">导出</Button></Toolbar>;`,
    // 不像列的对象(没有 title / dataIndex / key)
    `const x = { render: () => <Button variant="primary">x</Button> };`,
    // 别的组件的 actions / below
    `<Card actions={<Button variant="primary">x</Button>} />;`,
    // 别的组件名
    `const c = { title: "操作", render: () => <SplitButton variant="primary">x</SplitButton> };`,
    // 整文件放行
    { code: `const c = { title: "操作", render: () => <Button variant="primary">x</Button> };`, filename: "legacy/old.tsx", options: [{ allow: ["legacy/**"] }] },
  ],
  invalid: [
    { code: `const c = { title: "操作", key: "ops", render: (_, r) => <Button variant="primary" size="xs">审核</Button> };`, errors: [emphasis("primary")] },
    // 没写 variant:按 Button 缺省算(其余 outline,iconOnly 为 ghost)
    { code: `const c = { title: "操作", render: (_, r) => <Button size="xs">审核</Button> };`, errors: [emphasis("outline")] },
    { code: `const c = { title: "操作", render: (_, r) => <Button iconOnly aria-label="更多" />};`, errors: [emphasis("ghost")] },
    { code: `const c = { dataIndex: "op", render: function (_, r) { return <Button variant="outline">关联</Button>; } };`, errors: [emphasis("outline")] },
    { code: `<ClientTable actions={{ title: "操作", render: (r) => <Button variant="primary" size="xs">审核</Button> }} />;`, errors: [emphasis("primary")] },
    { code: `actionsColumn({ render: () => <Button variant="secondary">查看</Button> });`, errors: [emphasis("secondary")] },
    // 手写列数组里的操作列(只有 key + onCell + render)同样管:ghost 灰字也不是行动作档
    {
      code: `<DensityTable columns={[{ key: "actions", onCell: () => ({ className: "text-right" }), render: (_, item) => <><Button variant="ghost" size="sm">停用</Button><Button variant="ghost-danger" size="sm">删除</Button></> }]} />;`,
      errors: [emphasis("ghost")],
    },
    // 三元任一分支不是链接即报
    { code: `const c = { title: "操作", render: (_, r) => <Button variant={r.urgent ? "primary" : "link"}>办理</Button> };`, errors: [emphasis("primary")] },
    // ListRow 的 actions / below
    { code: `<ListRow title="x" below={<div><Button variant="primary">出库</Button></div>} />;`, errors: [emphasis("primary")] },
    { code: `<ListRow title="x" actions={[{ key: "a", label: <Button variant="outline">x</Button> }]} />;`, errors: [emphasis("outline")] },
    // 命名空间写法与 components 选项
    { code: `const c = { title: "操作", render: () => <UI.Button variant="primary">x</UI.Button> };`, errors: [emphasis("primary")] },
    { code: `const c = { title: "操作", render: () => <ActionButton variant="danger">x</ActionButton> };`, options: [{ components: ["ActionButton"] }], errors: [emphasis("danger", "ActionButton")] },
  ],
});

describe("easy-ui 表格类规则注册", () => {
  it("TABLE_RULES 指向插件里真实存在的规则", () => {
    expect(TABLE_RULES).toEqual(["easy-ui/no-badge-in-numeric-column", "easy-ui/row-action-emphasis", "easy-ui/no-cell-padding-style", "easy-ui/no-hand-built-actions-column"]);
    expect(TABLE_JSX_RULES).toEqual(["easy-ui/no-badge-in-numeric-column", "easy-ui/row-action-emphasis"]);
    expect(TABLE_COLUMN_RULES).toEqual(["easy-ui/no-cell-padding-style", "easy-ui/no-hand-built-actions-column"]);
    for (const rule of TABLE_RULES) expect(easyUiPlugin.rules).toHaveProperty(rule.replace("easy-ui/", ""));
  });

  it("默认 numericKeys 覆盖约定的词尾", () => {
    const pattern = new RegExp(DEFAULT_NUMERIC_KEYS, "i");
    for (const key of ["amount", "qty", "quantity", "overdueCount", "unitPrice", "balance", "total", "hours", "score", "weight"]) {
      expect(pattern.test(key)).toBe(true);
    }
    for (const key of ["status", "accountName", "countryCode", "account", "bankAccount", "userAccount", "subAccount"]) expect(pattern.test(key)).toBe(false);
  });

  it("numericKeys 不是合法正则时给出可读报错", () => {
    const context = { options: [{ numericKeys: "(" }], filename: "app/t.tsx", cwd: "/repo" };
    expect(() => noBadgeInNumericColumn.create(context)).toThrow(/numericKeys 不是合法正则/);
  });
});
