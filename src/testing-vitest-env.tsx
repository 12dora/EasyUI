"use client";

/**
 * `@easy-enterprise/ui/testing/vitest-env` — 宿主 vitest 环境的不变量自检。
 *
 * `easyUiVitestPreset`(`@easy-enterprise/ui/vitest`)把 antd 技术栈按 ESM 预打包成一套;配置一旦漂掉(没用预设、自行别名
 * antd / rc-form / dayjs、升级后别名失效),症状是远处的「FieldContext 为 undefined」「表单读不到上下文」「日期语言包不生效」,
 * 很难一眼看出是配置问题。宿主放一个很小的测试文件,让这些症状在第一个用例里就以一句话报出来:
 *
 *   // tests/easyui-env.test.tsx(需要 DOM 环境:dom 项目,或文件首行 `// @vitest-environment happy-dom`)
 *   import { describeEasyUiVitestEnv } from "@easy-enterprise/ui/testing/vitest-env";
 *   import dayjs from "dayjs";
 *   import { describe, it } from "vitest";
 *   describeEasyUiVitestEnv({ describe, it, dayjs });
 *
 * 不直接 import vitest:本包不把 vitest 列为依赖,`describe` / `it` 由宿主文件传入。
 * `dayjs` 必须是宿主自己 import 的那份:本包解析到的 dayjs 可能与宿主不是同一份,由本包代 import 会把「宿主与 antd 分叉」探成假通过。
 * 各探针同时导出(`checkFormContext` / `checkSingleDayjs` / `checkAntdEsm`),返回 `null` 表示正常,否则返回一行中文原因与改法。
 */
import { FieldContext } from "@rc-component/form";
import { Calendar, Form } from "antd";
import * as antdNamespace from "antd";
import { useContext, type Context } from "react";

import { mount } from "./testing-mount";

const FIX = "vite.config 未用 easyUiVitestPreset,或自行别名了 antd / @rc-component/form / dayjs;改用 easyUiVitestPreset({ root }) 并去掉自己的别名";

/** 探针结果:`null` 正常,字符串为原因与改法。 */
export type EnvProblem = string | null;

/** 渲染类探针需要 DOM;没有时直接抛出怎么配,而不是报成「环境漂了」。 */
function assertDom(): void {
  if (typeof document === "undefined") throw new Error("环境自检需要 DOM 环境:放进 dom 项目,或文件首行加 // @vitest-environment happy-dom。");
}

/** 取 Form 内外两处对 `fieldContext` 的读值。 */
async function readFieldContext(fieldContext: Context<unknown>): Promise<{ inside: unknown; outside: unknown }> {
  const seen: { inside?: unknown; outside?: unknown } = {};
  function Reader({ slot }: { slot: "inside" | "outside" }) {
    seen[slot] = useContext(fieldContext);
    return null;
  }
  function Host() {
    const [form] = Form.useForm();
    return (
      <Form form={form}>
        <Reader slot="inside" />
      </Form>
    );
  }
  const view = await mount(
    <>
      <Reader slot="outside" />
      <Host />
    </>,
  );
  await view.unmount();
  return { inside: seen.inside, outside: seen.outside };
}

/**
 * antd 表单上下文:antd `<Form>` 里读到的 `@rc-component/form` 的 `FieldContext` 必须是真实表单实例(与 Form 外的缺省值不同,
 * 且带 `getInternalHooks`)。宿主引入的 rc-form 与 antd 内部的 rc-form 不是同一份时,Form 提供的是另一个 Context 对象,这里读到的是缺省值。
 * @param options.fieldContext 要探测的 Context,缺省为宿主引入的 `FieldContext`(单测可传自建 Context 模拟「第二份实例」)。
 */
export async function checkFormContext({ fieldContext = FieldContext as Context<unknown> } = {}): Promise<EnvProblem> {
  assertDom();
  const broken = `antd Form 的 FieldContext 与宿主引入的 @rc-component/form 不是同一份实例(EasyUI / antd / rc-form 应共用一份):${FIX}。`;
  if (!fieldContext) return broken;
  try {
    const { inside, outside } = await readFieldContext(fieldContext);
    const hooks = (inside as { getInternalHooks?: unknown } | null)?.getInternalHooks;
    return inside !== outside && typeof hooks === "function" ? null : broken;
  } catch {
    return broken;
  }
}

/** 取 antd 日历格子里拿到的日期对象(由 antd 自己 import 的 dayjs 创建)。 */
async function dayjsFromAntd(): Promise<unknown> {
  let captured: unknown;
  const view = await mount(
    <Calendar
      fullscreen={false}
      cellRender={(date, info) => {
        captured ??= date;
        return info.originNode;
      }}
    />,
  );
  await view.unmount();
  return captured;
}

/**
 * 单份 dayjs:antd 日期组件产出的 dayjs 对象与宿主 `dayjs()` 的原型是同一个对象。dayjs 的 `locale()` / `extend()` 改的是模块级状态与
 * `Dayjs.prototype`,两份实例时宿主设的语言包 / 插件在 antd 日期里不生效;原型同一性不依赖 dayjs 版本与 antd 内部实现。
 * @param options.dayjs 宿主自己 import 的 dayjs(必传:本包代 import 的那份可能与宿主不是同一份;单测可传返回异种原型的替身)。
 */
export async function checkSingleDayjs({ dayjs: hostDayjs }: { dayjs: () => object }): Promise<EnvProblem> {
  assertDom();
  const fromAntd = await dayjsFromAntd();
  const same = typeof fromAntd === "object" && fromAntd !== null && Object.getPrototypeOf(fromAntd) === Object.getPrototypeOf(hostDayjs());
  return same ? null : `宿主的 dayjs 与 antd 日期组件用的不是同一份(宿主设的语言包 / 插件在 antd 里不生效):${FIX},extraPrebundle 里追加的包也不能自带 dayjs。`;
}

/**
 * antd 走 ESM:预设把 antd 指到 `es/` 入口,命名空间是真正的 ESM 命名空间;落到 CJS 的 `lib/` 时,vite 的互操作会给命名空间加一个
 * `default`(即 `module.exports`,带 `__esModule`),或把 `__esModule` 直接摊在命名空间上。只看这个互操作痕迹,不依赖 antd 的文件布局。
 * @param options.namespace 要检查的 antd 命名空间,缺省为 `import * as antd`(单测可传带 CJS 痕迹的替身)。
 */
export function checkAntdEsm({ namespace = antdNamespace as object } = {}): EnvProblem {
  const { __esModule, default: exported } = namespace as { __esModule?: boolean; default?: { __esModule?: boolean } };
  // 互操作有两种形状:module.exports 放进 default,或直接摊在命名空间上;两处都认。
  const cjs = __esModule === true || exported?.__esModule === true;
  return cjs ? `antd 被解析到 CJS 的 lib/ 构建(预打包产物无具名导出、同一包出现两份):${FIX}。` : null;
}

/** 宿主测试文件传入的 vitest 接口(结构子集,不 import vitest)。 */
export interface VitestSuiteApi {
  describe(name: string, factory: () => void): unknown;
  it(name: string, test: () => unknown): unknown;
}

/** `describeEasyUiVitestEnv` 的入参:vitest 接口 + 宿主自己 import 的 dayjs。 */
export interface VitestEnvOptions extends VitestSuiteApi {
  /** 宿主自己 `import dayjs from "dayjs"` 的那份,拿它与 antd 日期组件用的比较。 */
  dayjs: () => object;
}

/** 注册三条环境不变量用例;失败信息是一行中文(原因 + 改法)。 */
export function describeEasyUiVitestEnv({ describe, it, dayjs }: VitestEnvOptions): void {
  const checks: ReadonlyArray<readonly [title: string, run: () => EnvProblem | Promise<EnvProblem>]> = [
    ["antd Form 与宿主的 @rc-component/form 共用同一份 FieldContext", () => checkFormContext()],
    ["宿主的 dayjs 与 antd 日期组件是同一份", () => checkSingleDayjs({ dayjs })],
    ["antd 解析到 ESM 构建而非 CJS lib/", () => checkAntdEsm()],
  ];
  describe("EasyUI vitest 环境", () => {
    for (const [title, run] of checks) {
      it(title, async () => {
        const problem = await run();
        if (problem !== null) throw new Error(problem);
      });
    }
  });
}
