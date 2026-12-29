// @vitest-environment happy-dom
/**
 * User risk: 中文宿主里日期面板的按钮是中文,月份 / 星期却是英文(Oct / Su Mo Tu)。根因是 dayjs 中文语言
 * 只靠纯副作用导入登记,宿主打包优化(Next `optimizePackageImports: ["dayjs"]`)把它丢掉了。
 * 这里钉住:登记是显式调用(删掉后再调用即恢复),中文环境里打开区间面板看到的是「10月」「一 … 日」。
 */
import dayjs from "dayjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { registerDayjsZh } from "./dayjs-zh";
import { FieldRangePicker } from "./field-adapter-date";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("dayjs 中文语言登记", () => {
  it("导入 provider-zh 后 zh / zh-cn 已登记,全局语言不变", () => {
    expect(dayjs.Ls["zh-cn"]?.monthsShort).toContain("10月");
    expect(dayjs.Ls.zh).toBeDefined();
    expect(dayjs.locale()).toBe("en");
  });

  it("registerDayjsZh 显式登记(不依赖语言文件的副作用),可重复调用", () => {
    delete dayjs.Ls["zh-cn"];
    delete dayjs.Ls.zh;
    registerDayjsZh();
    registerDayjsZh();
    expect(dayjs().locale("zh-cn").format("MMM")).toMatch(/^\d+月$/);
    expect(dayjs.Ls.zh).toBeDefined();
    expect(dayjs.locale()).toBe("en");
  });
});

describe("EasyAntdProviderZh 日期面板", () => {
  it("区间面板的月份与星期是中文", async () => {
    view = await mount(
      <EasyAntdProviderZh>
        <FieldRangePicker open testId="span" defaultPickerValue={[dayjs("2026-10-01"), dayjs("2026-11-01")]} />
      </EasyAntdProviderZh>,
    );
    const panel = document.body.querySelector<HTMLElement>(".ant-picker-dropdown");
    expect(panel).not.toBeNull();
    const text = panel!.textContent ?? "";
    expect(text).toContain("10月");
    expect(text).not.toMatch(/Oct|Nov/);
    const weekdays = Array.from(panel!.querySelector("thead")!.querySelectorAll("th"), (th) => th.textContent);
    expect(weekdays).toEqual(["一", "二", "三", "四", "五", "六", "日"]);
  });
});

describe("EasyAntdConfig button.autoInsertSpace", () => {
  // 两个汉字的 antd 按钮:antd 原生在字间插空格(「确 定」),宿主可经 EasyUI 关掉,不再嵌第二层 ConfigProvider。
  const label = async (props: { button?: { autoInsertSpace?: boolean } }) => {
    const { Button } = await import("antd");
    view = await mount(
      <EasyAntdProviderZh {...props}>
        <Button data-test-id="ok">确定</Button>
      </EasyAntdProviderZh>,
    );
    const text = document.body.querySelector("[data-test-id='ok']")?.textContent ?? "";
    await view.unmount();
    view = null;
    return text;
  };

  it("缺省保持 antd 原生(插空格);{ autoInsertSpace: false } 时原样「确定」", async () => {
    expect(await label({})).toBe("确 定");
    expect(await label({ button: { autoInsertSpace: true } })).toBe("确 定");
    expect(await label({ button: { autoInsertSpace: false } })).toBe("确定");
  });
});
