// @vitest-environment happy-dom
/**
 * 用户风险:宿主把外壳(自带 MotionPolicy)嵌在 EasyAntdProvider 里,外壳设 motionLevel="none" 时
 * motion-levels.css 已关掉所有 CSS 动画,antd 却仍按 default 开着动效 —— rc-motion 等不到 animationend,
 * Modal 关不掉、遮罩留在页面上,Select 下拉卡住。Provider 必须跟随 <html> 镜像。
 */
import { Table } from "antd";
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_DOM_ATTRIBUTE, MotionPolicy } from "../motion-policy";
import { EasyAntdProvider } from ".";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute(MOTION_DOM_ATTRIBUTE);
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else Reflect.deleteProperty(window, "matchMedia");
});

const TABLE = <Table dataSource={[]} columns={[{ title: "Name", dataIndex: "name", key: "name" }]} rowKey="id" />;

describe("EasyAntdProvider 跟随下层 MotionPolicy 的 <html> 镜像", () => {
  it("Provider 之下的 Policy level=none 也关闭 antd 动效", async () => {
    installReducedMotion(false);
    view = await mount(
      <EasyAntdProvider locale="en">
        <MotionPolicy level="none">{TABLE}</MotionPolicy>
      </EasyAntdProvider>,
    );
    expect(document.documentElement.getAttribute(MOTION_DOM_ATTRIBUTE)).toBe("none");
    expect(document.head.textContent).toContain("--ant-motion-duration-mid:0s");
  });

  it("Provider 之下的 Policy level=subtle 缩短 antd 时长", async () => {
    installReducedMotion(false);
    view = await mount(
      <EasyAntdProvider locale="en">
        <MotionPolicy level="subtle">{TABLE}</MotionPolicy>
      </EasyAntdProvider>,
    );
    expect(document.head.textContent).toContain("--ant-motion-duration-mid:0.12s");
  });
});
