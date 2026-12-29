/**
 * easy-ui/require-loader-signal 单测(eslint RuleTester,跑在 vitest 里)。
 *
 * useAsyncData 的加载函数与 useLongTask().start 的任务函数没把 signal 透传给请求必报:
 * 没有形参、形参声明了没用到、`({ signal })` 解构了没用到、ctx 只调 setProgress、同文件标识符与 useCallback 包装同样追踪;
 * 用到 signal(含位置参数、重命名、ctx.signal、整个 ctx 传出)、withSignal 系包装、导入 / 形参 / 未知工厂返回的加载函数、
 * 非 LongTask 的 start、测试文件、allow 放行不报;helpers / ignoreTests 选项生效。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { LOADER_RULES, easyUiPlugin } from "./index.mjs";
import { requireLoaderSignal } from "./require-loader-signal.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const languageOptions = { ecmaVersion: "latest", sourceType: "module" };
const tester = new RuleTester({ languageOptions });
const tsTester = new RuleTester({ languageOptions: { ...languageOptions, parser: tsParser } });

const unused = { messageId: "unusedSignal" };
const unusedTask = { messageId: "unusedTaskSignal" };

tester.run("easy-ui/require-loader-signal", requireLoaderSignal, {
  valid: [
    // useCallback 透传 signal 并放进 init
    `useAsyncData(useCallback((signal) => listCustomers(params, { signal }), [params]), enabled, { key });`,
    `useAsyncData((signal) => fetch(url, { signal }));`,
    // 位置参数传出 / 重命名 / 解构 / 默认值
    `useAsyncData((signal) => fetchOrders(page, signal));`,
    `useAsyncData((abort) => fetchOrders(page, abort));`,
    `useAsyncData(({ signal }) => api({ signal }));`,
    `useAsyncData(({ signal: s }) => api(s));`,
    `useAsyncData((signal = fallback) => api(signal));`,
    `useAsyncData((...args) => api(...args));`,
    // 命名空间调用
    `Ui.useAsyncData((signal) => api(1, { signal }));`,
    // withSignal 系包装:不展开
    `useAsyncData(withSignal(loadNotifications), canView, { key });`,
    `useAsyncData(withSignalArgs(listOrders, params));`,
    `useAsyncData(useCallback(withSignal(loadNotifications), []));`,
    `useAsyncData(withSignal(() => api()));`,
    // 同文件标识符 / 函数声明
    `const load = (signal) => api({ signal }); useAsyncData(load);`,
    `function load(signal) { return api({ signal }); } useAsyncData(load);`,
    `const load = useCallback((signal) => api({ signal }), []); useAsyncData(load);`,
    `const load = useMemo(() => (signal) => api({ signal }), []); useAsyncData(load);`,
    // 看不到函数体:导入 / 形参 / 未知工厂 / 成员 / bind
    `import { load } from "./api"; useAsyncData(load);`,
    `function useRows(load) { return useAsyncData(load); }`,
    `useAsyncData(makeLoader(id));`,
    `useAsyncData(api.load);`,
    `useAsyncData(load.bind(null));`,
    `useAsyncData();`,
    // LongTask:ctx.signal / 解构 signal / 整个 ctx 传出 / 别名
    `const task = useLongTask(); task.start(async (ctx) => save({ signal: ctx.signal }));`,
    `const task = useLongTask(); task.start(async ({ signal }) => upload(signal));`,
    `const task = useLongTask(); task.start(async (ctx) => { ctx.setProgress(0.5); return upload(ctx.signal); });`,
    `const task = useLongTask(); task.start(async (ctx) => run(ctx));`,
    `const { start } = useLongTask(); start(async (ctx) => save(ctx.signal));`,
    `const { start: run } = useLongTask(); run(async ({ signal }) => save(signal));`,
    `useLongTask().start(async (ctx) => save(ctx.signal));`,
    `const task = useLongTask(); task.start(useCallback(async (ctx) => save(ctx.signal), []));`,
    // 不是 LongTask 的 start
    `xhr.start(async () => save());`,
    `const timer = makeTimer(); timer.start(() => 1);`,
    `import { start } from "./boot"; start(() => 1);`,
    `const { start } = useTimer(); start(() => 1);`,
    // 测试文件默认不查
    { code: `useAsyncData(() => api());`, filename: "src/orders.test.ts" },
    { code: `useAsyncData(() => api());`, filename: "src/orders.spec.tsx" },
    { code: `useAsyncData(() => api());`, filename: "tests/orders.ts" },
    // allow:整文件放行
    { code: `useAsyncData(() => api());`, filename: "app/legacy/rows.ts", options: [{ allow: ["app/legacy/**"] }] },
    // helpers:自家适配器不展开
    { code: `useAsyncData(cancellable(() => api()));`, options: [{ helpers: ["cancellable"] }] },
  ],
  invalid: [
    // 反例:读取函数没有透传 signal
    { code: `useAsyncData(() => listCustomers(params), enabled, { key });`, errors: [unused] },
    { code: `useAsyncData(useCallback(() => listCustomers(params), [params]));`, errors: [unused] },
    // 声明了没传
    { code: `useAsyncData((signal) => listCustomers(params));`, errors: [unused] },
    { code: `useAsyncData(({ signal }) => listCustomers(params));`, errors: [unused] },
    { code: `useAsyncData(({ page }) => listCustomers(page));`, errors: [unused] },
    { code: `useAsyncData(async function (signal) { return listCustomers(params); });`, errors: [unused] },
    // 同文件标识符
    { code: `function loadNotifications() { return api(); } useAsyncData(loadNotifications);`, errors: [unused] },
    { code: `const load = () => api(); useAsyncData(load);`, errors: [unused] },
    { code: `const load = useCallback(() => api(), []); useAsyncData(load);`, errors: [unused] },
    { code: `const a = () => api(); const b = a; useAsyncData(b);`, errors: [unused] },
    // 命名空间
    { code: `Ui.useAsyncData(() => api());`, errors: [unused] },
    // 同一个加载函数被两处使用只报一次
    { code: `const load = () => api(); useAsyncData(load); useAsyncData(load, false);`, errors: [unused] },
    // 没有被 helpers 信任的包装:检查其内联函数
    { code: `useAsyncData(cancellable(() => api()));`, errors: [unused] },
    { code: `useAsyncData(withSignal(() => api()));`, options: [{ helpers: ["other"] }], errors: [unused] },
    // LongTask
    { code: `const task = useLongTask(); task.start(async () => save());`, errors: [unusedTask] },
    { code: `const task = useLongTask(); task.start(async (ctx) => save());`, errors: [unusedTask] },
    { code: `const task = useLongTask(); task.start(async (ctx) => { ctx.setProgress(1); return save(); });`, errors: [unusedTask] },
    { code: `const task = useLongTask(); task.start(async ({ setProgress }) => { setProgress(1); });`, errors: [unusedTask] },
    { code: `const { start } = useLongTask(); start(async () => save());`, errors: [unusedTask] },
    { code: `const { start: run } = useLongTask(); run(async (ctx) => save());`, errors: [unusedTask] },
    { code: `useLongTask().start(async () => save());`, errors: [unusedTask] },
    { code: `const task = useLongTask(); const job = async () => save(); task.start(job);`, errors: [unusedTask] },
    // ignoreTests: false 时测试文件也查
    { code: `useAsyncData(() => api());`, filename: "src/orders.test.ts", options: [{ ignoreTests: false }], errors: [unused] },
    // allow 只放行匹配的文件
    { code: `useAsyncData(() => api());`, filename: "app/rows.ts", options: [{ allow: ["app/legacy/**"] }], errors: [unused] },
  ],
});

tsTester.run("easy-ui/require-loader-signal (ts)", requireLoaderSignal, {
  valid: [
    `useAsyncData((signal: AbortSignal) => api(params, { signal }));`,
    `const load = ((signal: AbortSignal) => api({ signal })) as Loader; useAsyncData(load);`,
    `const task = useLongTask<string>(); task.start(async (ctx: LongTaskContext) => save(ctx.signal));`,
  ],
  invalid: [
    { code: `useAsyncData((signal: AbortSignal) => api(params));`, errors: [unused] },
    { code: `const load = (() => api()) as Loader; useAsyncData(load);`, errors: [unused] },
    { code: `const load = useCallback(async (): Promise<Page> => api(), []); useAsyncData(load!);`, errors: [unused] },
    { code: `const task = useLongTask<string>(); task.start(async (ctx: LongTaskContext) => save());`, errors: [unusedTask] },
  ],
});

describe("easy-ui require-loader-signal 注册", () => {
  it("规则挂在插件上并归入 LOADER_RULES", () => {
    expect(easyUiPlugin.rules["require-loader-signal"]).toBe(requireLoaderSignal);
    expect(LOADER_RULES).toEqual(["easy-ui/require-loader-signal"]);
  });
});
