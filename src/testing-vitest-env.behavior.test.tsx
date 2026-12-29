// @vitest-environment happy-dom
/**
 * 用户风险:宿主 vitest 配置漂离 `easyUiVitestPreset` 时,环境自检该红却不红(假通过),或红得没有可操作的原因。
 * EasyUI 自己的 vitest 配置不用预设(antd 走 CJS),所以这里只在正常环境验证「两份实例」「CJS 痕迹」这些失败分支能被探到,
 * 预设下三条全绿由宿主跑(见 CHANGELOG 的验证方式)。
 */
import dayjs from "dayjs";
import { createContext } from "react";
import { describe, expect, it, vi } from "vitest";

import { checkAntdEsm, checkFormContext, checkSingleDayjs, describeEasyUiVitestEnv } from "./testing-vitest-env";

describe("checkFormContext", () => {
  it("同一份 rc-form:通过", async () => {
    expect(await checkFormContext()).toBeNull();
  });

  it("宿主引入的是另一份 Context(第二份 rc-form):报不是同一份并给改法", async () => {
    const problem = await checkFormContext({ fieldContext: createContext<unknown>({}) });
    expect(problem).toMatch(/FieldContext.*不是同一份实例.*easyUiVitestPreset/);
  });

  it("FieldContext 为空(互操作改写出错):同样报出,不抛", async () => {
    const problem = await checkFormContext({ fieldContext: null as never });
    expect(problem).toMatch(/FieldContext/);
  });
});

describe("checkSingleDayjs", () => {
  it("同一份 dayjs:通过", async () => {
    expect(await checkSingleDayjs({ dayjs })).toBeNull();
  });

  it("宿主 dayjs 的原型与 antd 的不同:报出", async () => {
    const otherCopy = () => Object.create({ isOtherDayjs: true }) as object;
    expect(await checkSingleDayjs({ dayjs: otherCopy })).toMatch(/dayjs.*不是同一份.*easyUiVitestPreset/);
  });
});

describe("checkAntdEsm", () => {
  it("具名命名空间(ESM):通过", () => {
    expect(checkAntdEsm({ namespace: { Form: () => null } })).toBeNull();
  });

  it("命名空间带 CJS 互操作的 default(__esModule):报 lib/ 并给改法", () => {
    expect(checkAntdEsm({ namespace: { default: { __esModule: true } } })).toMatch(/CJS.*lib\/.*easyUiVitestPreset/);
  });

  it("__esModule 直接摊在命名空间上(无 default):同样判为 CJS", () => {
    expect(checkAntdEsm({ namespace: { __esModule: true, Form: () => null } })).toMatch(/CJS.*lib\//);
  });

  it("命名空间有 default 但不是 CJS 痕迹:不误报", () => {
    expect(checkAntdEsm({ namespace: { default: { Form: () => null } } })).toBeNull();
  });
});

describe("describeEasyUiVitestEnv", () => {
  it("注册三条用例,失败时抛一行中文原因", async () => {
    const tests: Array<[string, () => unknown]> = [];
    const api = { describe: vi.fn((_name: string, factory: () => void) => factory()), it: (name: string, test: () => unknown) => void tests.push([name, test]) };
    describeEasyUiVitestEnv({ ...api, dayjs });
    expect(tests).toHaveLength(3);
    // EasyUI 自己的配置没有预设:antd 走 CJS 互操作,第三条应当红(也证明失败会以抛错的形式交给 vitest)。
    const esm = tests.find(([name]) => name.includes("ESM"));
    await expect(Promise.resolve().then(() => esm?.[1]())).rejects.toThrow(/lib\//);
  });

  it("探的是入参里宿主的 dayjs,不是本包自己 import 的", async () => {
    const tests: Array<[string, () => unknown]> = [];
    const otherCopy = () => Object.create({ isOtherDayjs: true }) as object;
    describeEasyUiVitestEnv({ describe: (_name, factory) => factory(), it: (name, test) => void tests.push([name, test]), dayjs: otherCopy });
    const dayjsCase = tests.find(([name]) => name.includes("dayjs"));
    await expect(Promise.resolve().then(() => dayjsCase?.[1]())).rejects.toThrow(/dayjs/);
  });
});
