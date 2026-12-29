// @vitest-environment happy-dom
/**
 * User risk: this provider is the only antd bridge a host mounts. If the locale
 * pack or the control geometry stops reaching antd, every antd surface in that
 * host drifts away from the native EasyUI pages at once — and a second cssVar
 * provider nested inside would make the two fight over the same `--ant-*`
 * variables.
 */
import { Button, Table } from "antd";
import { afterEach, describe, expect, it } from "vitest";

import { CONTROL } from "../control-tokens";
import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { COLOR, FONT, appearanceTokens } from "../tokens";
import { actionFamilyOf } from "./appearance-token";
import { EASY_ANTD_THEME_TOKEN, EasyAntdProvider, EasyAntdProviderEn, EasyAntdProviderZh, createEasyAntdTheme } from ".";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

/** antd 注入的 `<style>` 里,包含某个组件选择器的那些。 */
function antdStylesContaining(selector: string): string[] {
  return Array.from(document.head.querySelectorAll("style"), (el) => el.textContent ?? "").filter((text) =>
    text.includes(selector),
  );
}

const EMPTY_TABLE = <Table dataSource={[]} columns={[{ title: "Name", dataIndex: "name", key: "name" }]} rowKey="id" />;

describe("EasyAntdProvider", () => {
  it("picks the locale pack from the locale prop", async () => {
    view = await mount(<EasyAntdProvider locale="zh-CN">{EMPTY_TABLE}</EasyAntdProvider>);
    expect(view.host.querySelector(".ant-empty-description")?.textContent).toBe("暂无数据");
    await view.rerender(<EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>);
    expect(view.host.querySelector(".ant-empty-description")?.textContent).toBe("No data");
  });

  it("exposes the same two locales as standalone components for code splitting", async () => {
    view = await mount(<EasyAntdProviderZh>{EMPTY_TABLE}</EasyAntdProviderZh>);
    expect(view.host.querySelector(".ant-empty-description")?.textContent).toBe("暂无数据");
    await view.rerender(<EasyAntdProviderEn>{EMPTY_TABLE}</EasyAntdProviderEn>);
    expect(view.host.querySelector(".ant-empty-description")?.textContent).toBe("No data");
  });

  it("emits the kit control geometry as antd css variables", async () => {
    view = await mount(<EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>);
    // cssVar + hashed:false is what lets the host stylesheet and antd agree on
    // one set of values; the height is the contract EasyUI Field/Button share.
    expect(document.head.textContent).toContain(`--ant-control-height:${CONTROL.height}`);
  });

  it("passes host token overrides through to the antd css variables", async () => {
    // Hosts may mount the provider with a rounder radius; the override must
    // reach ConfigProvider, not just the exported helper.
    view = await mount(
      <EasyAntdProvider locale="en" token={{ borderRadius: 10 }}>
        {EMPTY_TABLE}
      </EasyAntdProvider>,
    );
    expect(document.head.textContent).toContain("--ant-border-radius:10");
    expect(document.head.textContent).toContain(`--ant-control-height:${CONTROL.height}`);
  });

  it("injects antd component styles inside @layer antd by default", async () => {
    // 层序由宿主 globals.css 第一行的 layers.css 决定:antd 排在 utilities 之前,
    // 工具类不用 `!` 就能覆盖 antd。
    view = await mount(<EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>);
    const layered = antdStylesContaining(".ant-empty");
    expect(layered.length).toBeGreaterThan(0);
    expect(layered.some((text) => text.includes("@layer antd"))).toBe(true);
  });

  it("layer={false} keeps the previous unlayered injection for hosts not on layers.css yet", async () => {
    view = await mount(
      <EasyAntdProvider locale="en" layer={false}>
        {EMPTY_TABLE}
      </EasyAntdProvider>,
    );
    const styles = antdStylesContaining(".ant-empty");
    // 默认用例注入的分层样式可能仍留在 head(cssinjs 按路径缓存),所以只断言存在无层的那份。
    expect(styles.some((text) => !text.includes("@layer antd"))).toBe(true);
  });

  it("the default StyleProvider layer adds no DOM around children", async () => {
    view = await mount(
      <EasyAntdProvider locale="en">
        <span data-test-id="child">body</span>
      </EasyAntdProvider>,
    );
    expect(view.host.innerHTML).toBe('<span data-test-id="child">body</span>');
  });

  it("wraps a rendered antd component's styles (Button) in @layer antd", async () => {
    view = await mount(
      <EasyAntdProvider locale="en">
        <Button>保存</Button>
      </EasyAntdProvider>,
    );
    const buttonStyles = antdStylesContaining(".ant-btn");
    expect(buttonStyles.length).toBeGreaterThan(0);
    expect(buttonStyles.some((text) => text.includes("@layer antd"))).toBe(true);
  });

  it("turns antd motion off under prefers-reduced-motion", async () => {
    // antd 自带的 !important 过渡在 @layer antd 里,会压过 theme.css 无层的兜底,所以从 token 关。
    installReducedMotion();
    view = await mount(<EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>);
    expect(document.head.textContent).toContain("--ant-motion-duration-mid:0s");
  });

  it("renders children unchanged with and without the antd App wrapper", async () => {
    view = await mount(
      <EasyAntdProvider locale="en">
        <span data-test-id="child">body</span>
      </EasyAntdProvider>,
    );
    expect(view.host.innerHTML).toBe('<span data-test-id="child">body</span>');
    // `component={false}` means App adds context, not a DOM node — hosts that
    // need message/notification can opt in without a layout change.
    await view.rerender(
      <EasyAntdProvider locale="en" withApp>
        <span data-test-id="child">body</span>
      </EasyAntdProvider>,
    );
    expect(view.host.innerHTML).toBe('<span data-test-id="child">body</span>');
  });
});

describe("EASY_ANTD_THEME_TOKEN / createEasyAntdTheme", () => {
  it("keeps the kit control geometry and adds the default appearance colours", () => {
    expect(EASY_ANTD_THEME_TOKEN).toMatchObject({
      controlHeight: CONTROL.height,
      borderRadius: CONTROL.radius,
      fontFamily: "var(--font-sans)",
    });
    // 颜色取缺省外观(navy、浅色):主操作 = 操作色,链接 / 信息 = 强调色(tokens.test.ts 再把它们锁到 theme.css)。
    const tokens = appearanceTokens("navy", "light", null);
    const action = actionFamilyOf(tokens);
    expect(EASY_ANTD_THEME_TOKEN).toMatchObject({
      colorError: COLOR.signal,
      colorSuccess: COLOR.evergreen,
      colorInfo: COLOR.amber,
      colorLink: COLOR.amber,
      colorText: COLOR.ink,
      colorTextSecondary: COLOR.inkSoft,
      colorTextTertiary: COLOR.inkFaint,
      colorBgContainer: COLOR.paper,
      colorBgLayout: COLOR.paperDeep,
      colorPrimary: action.base,
      colorPrimaryHover: action.hover,
      colorTextLightSolid: action.on,
      fontFamily: FONT.sans,
    });
  });

  it("lets a host override one token without losing the rest (e.g. radius 10)", () => {
    const overridden = createEasyAntdTheme({ borderRadius: 10, borderRadiusSM: 10 });
    expect(overridden.borderRadius).toBe(10);
    // Heights are the shared contract; only the radius diverges.
    expect(overridden.controlHeight).toBe(CONTROL.height);
    expect(overridden.colorText).toBe(EASY_ANTD_THEME_TOKEN.colorText);
    // The shared token itself is untouched.
    expect(EASY_ANTD_THEME_TOKEN.borderRadius).toBe(CONTROL.radius);
  });

  it("radius 同时写 antd token 与包裹层 CSS 变量", async () => {
    view = await mount(
      <EasyAntdProvider locale="en" radius={{ control: 6, surface: 12 }}>
        {EMPTY_TABLE}
      </EasyAntdProvider>,
    );
    expect(document.head.textContent).toContain("--ant-border-radius:6px");
    expect(document.head.textContent).toContain("--ant-border-radius-lg:12px");
    expect(view.host.querySelector('[data-part="easy-radius"]')).not.toBeNull();
  });

  it("不传 radius 时不加包裹层,正文 14px", async () => {
    view = await mount(<EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>);
    expect(view.host.querySelector('[data-part="easy-radius"]')).toBeNull();
    expect(document.head.textContent).toContain("--ant-font-size:14px");
  });

  it("MotionPolicy none 关闭 antd 动效", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>
      </MotionPolicy>,
    );
    expect(document.head.textContent).toContain("--ant-motion-duration-mid:0s");
  });
});
