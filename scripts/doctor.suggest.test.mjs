/**
 * `easyui-doctor --suggest` 的检测器用例:内存文件系统,每个检测器一个正例与至少一个反例(误报防线)。
 * 参数 / 退出码的端到端见 doctor.cli.test.mjs。
 */
import { describe, expect, it } from "vitest";

import { ROOT, goodHost, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { formatReport, runDoctor, scopedFs } from "./doctor-core.mjs";
import { loadTypescript } from "./doctor-suggest-ast.mjs";
import { parseCatalog } from "./doctor-suggest-lib.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];

/** sources 的键相对 apps/web;库版本默认 0.12.0(所有检测器启用)。 */
function hostFiles(sources, { version = "0.12.0", extra = {} } = {}) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }), ...extra };
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return withChanges(files);
}

function suggest(sources, options) {
  return runSuggest({ fs: scopedFs(memoryFs(hostFiles(sources, options)), ROOT), apps: APPS });
}

const LIB_IMPORT = 'import { useAsyncData } from "@easy-enterprise/ui/data";';

/** 某个检测器的建议项(warn)。 */
function hits(checks, id) {
  return checks.filter((check) => check.id === id && check.status === "warn");
}

describe("suggest-cache-key", () => {
  it("useAsyncData 第三个实参里的 cacheKey(含简写)给出 key 写法与行号", () => {
    const code = [LIB_IMPORT, "const a = useAsyncData(load, true, { cacheKey: '/x/' + id });", "const b = useAsyncData(load, true, { cacheKey });"].join("\n");
    const found = hits(suggest({ "a.tsx": code }), "suggest-cache-key");
    expect(found.map((check) => [check.file, check.line, check.replacement])).toEqual([
      ["apps/web/a.tsx", 2, "key: '/x/' + id"],
      ["apps/web/a.tsx", 3, "key: cacheKey"],
    ]);
  });

  it("已经是 key、名为 cacheKeyOf 的函数、别的调用里的 cacheKey 都不报", () => {
    const code = [
      LIB_IMPORT,
      "function cacheKeyOf(p) { return p.id; }",
      "const a = useAsyncData(load, true, { key: cacheKeyOf(params) });",
      "const b = other(load, true, { cacheKey: 1 });",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }), "suggest-cache-key")).toEqual([]);
  });

  it("宿主自己的 useAsyncData 分叉(本地导入、没导入)里的 cacheKey 不报;别名导入的库版本照报", () => {
    const fork = 'import { useAsyncData } from "../lib/use-async-data";\nuseAsyncData(load, true, { cacheKey });';
    const global = "useAsyncData(load, true, { cacheKey });";
    const aliased = 'import { useAsyncData as useData } from "@easy-enterprise/ui";\nuseData(load, true, { cacheKey });';
    const found = suggest({ "a.tsx": fork, "b.tsx": global, "c.tsx": aliased });
    expect(hits(found, "suggest-cache-key").map((check) => check.file)).toEqual(["apps/web/c.tsx"]);
  });
});

describe("suggest-loader-signal", () => {
  it("无形参 / 形参没用到 / 经 useCallback 与局部变量绑定的加载函数都报", () => {
    const code = [
      LIB_IMPORT,
      "useAsyncData(() => fetchOrders(), true);",
      "useAsyncData((signal) => fetchOrders(), true);",
      "const load = useCallback(async () => api.get(1), []);",
      "useAsyncData(load, true);",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }), "suggest-loader-signal").map((check) => check.line)).toEqual([2, 3, 5]);
  });

  it("同名变量取最近作用域;被形参遮蔽时不猜", () => {
    const code = [
      LIB_IMPORT,
      "const load = (signal) => api(1, { signal });",
      "function Page() {",
      "  const load = useCallback(async () => api.get(2), []);",
      "  return useAsyncData(load, true);",
      "}",
      "function Other(load) {",
      "  return useAsyncData(load, true);",
      "}",
      "function Third() {",
      "  return useAsyncData(load, true);",
      "}",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }), "suggest-loader-signal").map((check) => check.line)).toEqual([5]);
  });

  it("透传了 signal、withSignal、导入的函数、纯常量加载都不报", () => {
    const code = [
      LIB_IMPORT,
      "useAsyncData((signal) => api(1, { signal }), true);",
      "useAsyncData(withSignal(loadNotifications), true);",
      "useAsyncData(loadFromElsewhere, true);",
      "useAsyncData(() => demoRows, true);",
      "useAsyncData(async ({ signal }) => api(2, { signal }), true);",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }), "suggest-loader-signal")).toEqual([]);
  });
});

describe("suggest-link-button", () => {
  it("LinkButton 只报一次;Link + buttonClasses / 按钮几何类也报", () => {
    const code = [
      'const a = <LinkButton href="/a" data-test-id="go">去</LinkButton>;',
      'const b = <Link href="/b" className={buttonClasses({ variant: "primary" })}>去</Link>;',
      'const c = <NextLink href="/c" className="inline-flex h-9 items-center bg-ink px-3 text-paper">去</NextLink>;',
      'const d = <NextLink href="/d" className="inline-flex h-9 items-center bg-action px-3 text-on-action">去</NextLink>;',
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }), "suggest-link-button");
    expect(found.map((check) => check.line)).toEqual([1, 2, 3, 4]);
    expect(found[0]?.fix).toContain("testId");
    expect(found[0]?.replacement).toContain("<Button href");
  });

  it("下划线文字链接、已经是 Button href 都不报", () => {
    const code = [
      'const a = <Link href="/a" className="text-sm underline hover:underline">详情</Link>;',
      'const b = <Link href="/b" className="inline-flex items-center gap-1 hover:underline">详情</Link>;',
      'const c = <Button href="/c">去</Button>;',
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }), "suggest-link-button")).toEqual([]);
  });
});

describe("suggest-shimmer", () => {
  it("手写脉冲块按形状给 Skeleton,嵌套只报最外层", () => {
    const code = [
      'const a = <div className="h-4 w-24 animate-pulse rounded bg-ink/[0.06]" />;',
      'const b = <div className="size-8 animate-pulse rounded-full" />;',
      'const c = <div className="animate-pulse h-40"><div className="animate-pulse h-4" /></div>;',
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }), "suggest-shimmer");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([
      [1, '<Skeleton shape="text" />'],
      [2, '<Skeleton shape="circle" />'],
      [3, '<Skeleton shape="rect" />'],
    ]);
  });

  it("旋转器、带事件、有真实内容、在 Skeleton / KeepPreviousFrame 里的不报", () => {
    const code = [
      'const a = <span data-part="spinner" className="animate-pulse" />;',
      'const b = <div className="animate-spin" />;',
      'const c = <div className="animate-pulse" onClick={go} />;',
      'const d = <div className="animate-pulse">加载中</div>;',
      'const e = <KeepPreviousFrame><div className="animate-pulse h-4" /></KeepPreviousFrame>;',
      'const f = <span className="size-2 animate-pulse rounded-full bg-signal" />;',
      'const g = <span className="h-2.5 w-2.5 animate-pulse rounded-full" />;',
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }), "suggest-shimmer")).toEqual([]);
  });
});

describe("suggest-async-data-fork / suggest-shell-fork", () => {
  it("本地导出 useAsyncData、或同时导出 read/writeAsyncData(任意文件名)报", () => {
    const found = hits(
      suggest({
        "lib/use-async-data.ts": "export function useAsyncData() { return null; }",
        "lib/swr.ts": "export const readAsyncData = () => 1;\nexport const writeAsyncData = () => 2;",
      }),
      "suggest-async-data-fork",
    );
    expect(found.map((check) => check.file)).toEqual(["apps/web/lib/swr.ts", "apps/web/lib/use-async-data.ts"]);
  });

  it("转出库的 useAsyncData、导入后再导出、只导出其中一个缓存函数(文件名不参与判断)都不报", () => {
    const found = suggest({
      "lib/a.ts": 'export { useAsyncData } from "@easy-enterprise/ui/data";',
      "lib/b.ts": 'import { useAsyncData } from "@easy-enterprise/ui/data";\nexport { useAsyncData };',
      "lib/async-data-cache.ts": "export const writeAsyncData = () => 1;",
    });
    expect(hits(found, "suggest-async-data-fork")).toEqual([]);
  });

  it("本地导出壳身份 / 通知 hook 或自写 createEnterpriseShellSession 报;用库的不报", () => {
    const found = suggest({
      "lib/a.ts": "export function useShellIdentity() { return null; }",
      "lib/b.ts": "function createEnterpriseShellSession() { return 1; }\nexport const session = createEnterpriseShellSession();",
      "lib/c.ts": 'import { createEnterpriseShellSession } from "@easy-enterprise/ui/enterprise";\nexport const session = createEnterpriseShellSession({});',
    });
    expect(hits(found, "suggest-shell-fork").map((check) => check.file)).toEqual(["apps/web/lib/a.ts", "apps/web/lib/b.ts"]);
  });
});

const ZH = '{ search: "搜索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页", expandRow: "展开", collapseRow: "收起" }';

describe("suggest-table-catalog", () => {
  it("与库默认文案一致:建议省略 labels;个别键不同:只保留不同的键(en 的 Ascending 也认)", () => {
    const en = '{ search: "Search", reset: "Reset", filter: "Filter", sortAsc: "Ascending", sortDesc: "Sort descending", empty: "No data", pageSize: "/ page", expandRow: "Expand row", collapseRow: "Collapse row" }';
    const found = hits(suggest({ "a.ts": `export const zh = ${ZH};\nexport const en = ${en};` }), "suggest-table-catalog");
    expect(found.map((check) => check.line)).toEqual([1, 2]);
    expect(found[0]?.replacement).toContain("省略 labels");
    expect(found[1]?.replacement).toBe('labels={{ sortAsc: "Ascending" }}');
  });

  it("宿主自己的文案(只有零星键相同)、键太少的对象不报", () => {
    const own = '{ search: "查找", reset: "清空", filter: "过滤", sortAsc: "正序", sortDesc: "倒序", empty: "暂无课程统计", pageSize: "条/页" }';
    const few = '{ search: "搜索", reset: "重置", filter: "筛选", empty: "暂无数据" }';
    expect(hits(suggest({ "a.ts": `export const own = ${own};\nexport const few = ${few};` }), "suggest-table-catalog")).toEqual([]);
  });

  it("目录取自宿主已安装的库(含引用其它常量的嵌套键),读不到才用内置兜底", () => {
    const custom = ZH.replace("搜索", "检索").replace("重置", "清除").replace("筛选", "过滤");
    const catalog = [
      "export const TABLE_LABEL_CATALOG = {",
      '  name: "table",',
      `  "zh-CN": ${custom.replace(" }", ", dateRange: DEFAULTS }")},`,
      `  en: ${ZH.replaceAll("搜索", "Search")},`,
      "};",
    ].join("\n");
    expect(parseCatalog({ ts: loadTypescript(), text: catalog })?.["zh-CN"].search).toBe("检索");
    expect(parseCatalog({ ts: loadTypescript(), text: "export const other = 1;" })).toBeNull();
    const source = { "a.ts": `export const t = ${custom};` };
    const installed = { [`${LIB_DIR}/src/table/table-labels.ts`]: catalog };
    expect(hits(suggest(source, { extra: installed }), "suggest-table-catalog")).toHaveLength(1);
    expect(hits(suggest(source), "suggest-table-catalog")).toEqual([]);
  });
});

const DEBOUNCED = [
  "export function Filter() {",
  "  const timer = useRef();",
  "  const onKey = (e) => { if (e.key === 'Enter') flush(); };",
  "  useEffect(() => { timer.current = setTimeout(() => run(value), 300); }, [value]);",
  "  return <Input value={value} onKeyDown={onKey} />;",
  "}",
].join("\n");

describe("suggest-search-input", () => {
  it("本地导出 SearchInput、Input + 200~500ms 防抖 + 回车的函数报", () => {
    const found = hits(suggest({ "a.tsx": "export function SearchInput() { return null; }", "b.tsx": DEBOUNCED }), "suggest-search-input");
    expect(found.map((check) => [check.file, check.line])).toEqual([
      ["apps/web/a.tsx", 1],
      ["apps/web/b.tsx", 1],
    ]);
  });

  it("用库的 SearchInput、延迟不在 200~500ms、没有回车处理都不报", () => {
    const own = ['import { SearchInput } from "@easy-enterprise/ui";', "export const Wrapped = () => <SearchInput />;", "export { SearchInput };"].join("\n");
    const slow = DEBOUNCED.replace("300", "2000");
    const noEnter = DEBOUNCED.replace("'Enter'", "'Tab'");
    expect(hits(suggest({ "a.tsx": own, "b.tsx": slow, "c.tsx": noEnter }), "suggest-search-input")).toEqual([]);
  });

  it("已装库版本低于 0.11 时整条跳过并说明", () => {
    const checks = suggest({ "b.tsx": DEBOUNCED }, { version: "0.10.1" });
    expect(hits(checks, "suggest-search-input")).toEqual([]);
    expect(checks.find((check) => check.id === "suggest-search-input")).toMatchObject({ status: "skip", file: "apps/web/package.json" });
  });
});

const NEXT_ROUTER = [
  'import Link from "next/link";',
  'import type { EasyRouter } from "@easy-enterprise/ui/router";',
  "export function useAdapter(): EasyRouter {",
  "  return { Link: AppLink, navigate, useLocation: useLoc };",
  "}",
  "function go(to: string) { window.location.assign(to); }",
].join("\n");

describe("suggest-next-router", () => {
  it("next/link + EasyRouter 三件套的本地适配报,有整页加载分支时提示 fullLoad", () => {
    const found = hits(suggest({ "components/next-router.tsx": NEXT_ROUTER }), "suggest-next-router");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ file: "apps/web/components/next-router.tsx", line: 4 });
    expect(found[0]?.fix).toContain("fullLoad");
    expect(found[0]?.replacement).toContain("@easy-enterprise/ui/next");
  });

  it("只用 next/link、或没有 EasyRouter 三件套的不报;库版本低于 0.12 跳过", () => {
    const plain = 'import Link from "next/link";\nexport const A = () => <Link href="/a">a</Link>;';
    expect(hits(suggest({ "a.tsx": plain }), "suggest-next-router")).toEqual([]);
    const old = suggest({ "components/next-router.tsx": NEXT_ROUTER }, { version: "0.11.0" });
    expect(hits(old, "suggest-next-router")).toEqual([]);
    expect(old.find((check) => check.id === "suggest-next-router")?.status).toBe("skip");
  });
});

describe("扫描范围与降级", () => {
  it("node_modules 不扫;汇总项是 pass 且没有 line", () => {
    const checks = suggest({ "a.tsx": "const x = 1;", "node_modules/pkg/b.tsx": "useAsyncData(load, true, { cacheKey });" });
    expect(checks.filter((check) => check.status === "warn")).toEqual([]);
    expect(checks[0]).toMatchObject({ id: "suggest-scan", status: "pass" });
    expect(checks[0]).not.toHaveProperty("line");
  });

  it("缺 typescript:一条 skip 并给修法", () => {
    const fs = scopedFs(memoryFs(hostFiles({})), ROOT);
    const checks = runSuggest({ fs, apps: APPS, ts: null });
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ id: "suggest-scan", status: "skip" });
    expect(checks[0]?.fix).toContain("typescript");
  });

  it("runDoctor 默认不带建议项;--suggest 追加 warn 但不改变 ok,文本报告是 file:line", () => {
    const files = hostFiles({ "components/a.tsx": `${LIB_IMPORT}\nuseAsyncData(load, true, { cacheKey });` });
    const fs = scopedFs(memoryFs(files), ROOT);
    expect(runDoctor({ fs }).checks.some((check) => check.id.startsWith("suggest-"))).toBe(false);
    const report = runDoctor({ fs, suggest: true });
    expect(report.ok).toBe(true);
    const row = report.checks.find((check) => check.id === "suggest-cache-key");
    expect(row).toMatchObject({ status: "warn", line: 2, replacement: "key: cacheKey" });
    const text = formatReport({ report, root: ROOT });
    expect(text).toContain("[警告] suggest-cache-key apps/web/components/a.tsx:2:");
    expect(text).toContain("替换:key: cacheKey");
  });
});

describe("suggest-adhoc-spacing", () => {
  const V13 = { version: "0.13.0" };

  it("Field / 表单容器 / 装 Field 的包裹层 / 模板区块上的手写纵向间距报,给修法与替换", () => {
    const code = [
      "export const A = () => (",
      "  <Form onSubmit={save}>",
      '    <div className="flex flex-col gap-3">',
      '      <Field label="a" className="mb-2"><Input /></Field>',
      "      <Field label=\"b\"><Input /></Field>",
      "    </div>",
      '    <FormGrid className="gap-6" />',
      "  </Form>",
      ");",
      'export const B = () => <ListPageTemplate header={h}><Card className="mt-4">x</Card></ListPageTemplate>;',
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V13), "suggest-adhoc-spacing");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([
      [3, "<FormGrid>…</FormGrid>"],
      [4, "删掉 mb-2"],
      [7, "删掉 gap-6"],
      [10, "删掉 mt-4"],
    ]);
    expect(found[0]?.detail).toContain("gap-3");
    expect(found[0]?.fix).toContain("easy-ui/no-adhoc-form-spacing");
  });

  it("横向间距、刻度变量、非表单布局、属性槽、.ts 文件都不报;库版本低于 0.13 跳过", () => {
    const code = [
      'export const A = () => <div className="flex items-center gap-2"><Field label="a" /></div>;',
      'export const B = () => <div className="gap-[var(--ui-gap-md,16px)] flex flex-col"><Field label="a" /></div>;',
      'export const C = () => <div className="space-y-4"><p className="mb-2">x</p></div>;',
      'export const D = () => <FormSection title="a" actions={<Button className="mt-1">x</Button>}><Field label="a" /></FormSection>;',
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code, "b.ts": "const x = 1;" }, V13), "suggest-adhoc-spacing")).toEqual([]);
    const old = suggest({ "a.tsx": '<Field className="mt-4" />;' }, { version: "0.12.0" });
    expect(hits(old, "suggest-adhoc-spacing")).toEqual([]);
    expect(old.find((check) => check.id === "suggest-adhoc-spacing")?.status).toBe("skip");
  });
});

describe("suggest-badge-usage", () => {
  const V13 = { version: "0.13.0" };

  it("长文字 / 单独成行 / 标题装饰 / 非状态列 / 一行超过 3 枚,与 easy-ui/badge-usage 同一份判定", () => {
    const code = [
      'import { Badge, StatusBadge, defineStatusMap } from "@easy-enterprise/ui";',
      'export const A = () => <p>说明 <Badge tone="danger">逾期三十天以上未回款</Badge></p>;',
      'export const B = () => <div className="mt-2"><Badge>新</Badge></div>;',
      'export const C = () => <div><h2>华东区</h2><Badge tone="info">重点</Badge></div>;',
      'export const cols = [{ title: "客户", dataIndex: "customerName", render: (v: string) => <Badge>{v}</Badge> }];',
      "export const D = () => <p>x <Badge>a</Badge><Badge>b</Badge><Badge>c</Badge><Badge>d</Badge></p>;",
      'export const M = defineStatusMap({ wait: { label: "等待财务主管最终审批", tone: "warning" } });',
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V13), "suggest-badge-usage");
    expect(found.map((check) => check.line)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(found[0]?.detail).toContain("逾期三十天以上未回款");
    expect(found[1]?.detail).toContain("单独占一行");
    expect(found[2]?.detail).toContain("<h2>");
    expect(found[3]?.detail).toContain("「客户」不是状态列");
    expect(found[4]?.detail).toContain("4 枚");
    expect(found[5]?.fix).toContain("defineStatusMap");
  });

  it("已删除的旧色调名(Badge / EnterpriseDependencyCard / ListRow 圆点 / 同文件常量 / 色调表)与徽标显示属性,与 easy-ui/badge-usage 同一份判定", () => {
    const code = [
      'import { Badge, EnterpriseDependencyCard } from "@easy-enterprise/ui";',
      'export const A = () => <p>x <Badge tone={ok ? "evergreen" : "amber"}>已连接</Badge></p>;',
      'export const B = () => <EnterpriseDependencyCard statusTone="signal" name="x" />;',
      'export const STATUS_TONE = { queued: "faint", sent: "amber" };',
      'export const cols = [{ title: "来源", dataIndex: "source", render: (v: string) => <Badge variant="category" tone="plum">{v}</Badge> }];',
      'export const C = () => <Field label="类型"><Badge variant="category" tone="plum">原料</Badge></Field>;',
      'export const D = () => <p>第 3 题 <Badge variant="category" tone="bond">单选</Badge></p>;',
      'export const E = () => <ListRow leading={{ kind: "dot", tone: "pending" }} title="x" />;',
      'export const cols2 = [{ title: "来源", dataIndex: "source", render: (v: string) => <Badge tone={v === "a" ? "info" : "neutral"}>{v}</Badge> }];',
      'const T = ok ? "pending" : "x";',
      'export const G = () => <p>x <Badge tone={T}>a</Badge></p>;',
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V13), "suggest-badge-usage");
    const detailOf = (index) => found[index]?.detail ?? "";
    const fixOf = (index) => found[index]?.fix ?? "";
    expect(found.map((check) => check.line)).toEqual([2, 2, 3, 4, 4, 5, 6, 8, 9, 11]);
    expect(detailOf(0)).toContain("evergreen");
    expect(detailOf(1)).toContain("改用 info");
    expect(detailOf(2)).toContain("改用 danger");
    expect(detailOf(3)).toContain("改用 muted");
    expect(fixOf(3)).toContain("evergreen→success");
    expect(detailOf(5)).toContain("属性「来源」");
    expect(detailOf(6)).toContain("属性「类型」");
    expect(detailOf(7)).toContain("改用 warning");
    expect(detailOf(8)).toContain("属性「来源」");
    expect(detailOf(9)).toContain("改用 warning");
  });

  it("文字旁的短状态、状态列、数值列、属性槽、三元两支、测试文件都不报;库版本低于 0.13 跳过", () => {
    const code = [
      'import { Badge, StatusBadge } from "@easy-enterprise/ui";',
      'export const A = () => <p>合同 HT-118 <Badge tone="warning">待审批</Badge></p>;',
      'export const cols = [{ title: "状态", dataIndex: "status", render: (v: string) => <StatusBadge status={v} labels={L} /> }];',
      'export const n = { title: "逾期", dataIndex: "overdueCount", align: "right", render: (v: number) => <Badge>{v}</Badge> };',
      'export const B = () => <Section title="x" badge={<Badge>已连接</Badge>} />;',
      "export const C = () => <p>x <Badge>a</Badge><Badge>b</Badge>{ok ? <Badge>c</Badge> : <Badge>d</Badge>}</p>;",
    ].join("\n");
    const lonely = 'import { Badge } from "@easy-enterprise/ui";\nexport const T = () => <div><Badge>x</Badge></div>;';
    expect(hits(suggest({ "a.tsx": code, "a.test.tsx": lonely }, V13), "suggest-badge-usage")).toEqual([]);
    const old = suggest({ "a.tsx": lonely }, { version: "0.12.0" });
    expect(hits(old, "suggest-badge-usage")).toEqual([]);
    expect(old.find((check) => check.id === "suggest-badge-usage")?.status).toBe("skip");
  });
});
