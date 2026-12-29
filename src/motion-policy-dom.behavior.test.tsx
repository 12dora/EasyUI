// @vitest-environment happy-dom
/**
 * 用户风险:MotionPolicy 只改了 React context,CSS 动效类和挂在 body 下的浮层(Dialog / Toast / 抽屉)
 * 拿不到档位 —— 打印 / 考试页设了「关闭」,弹窗和提示照样在动。这里钉住 DOM 标记:
 * 包裹节点的 data-easy-motion、最外层镜像到 <html>、卸载后还原、可关闭包裹与镜像。
 */
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "./enterprise/behavior-test-utils";
import {
  MOTION_DOM_ATTRIBUTE,
  MOTION_PRESETS,
  MotionPolicy,
  motionDomLevel,
  quieterMotionLevel,
  registerMotionPreset,
  useDocumentMotionLevel,
  useMotionDomLevel,
  type MotionProp,
} from "./motion-policy";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute(MOTION_DOM_ATTRIBUTE);
});

const htmlLevel = () => document.documentElement.getAttribute(MOTION_DOM_ATTRIBUTE);

function DomProbe({ motion }: { motion?: MotionProp }) {
  return <output data-part="dom-probe">{useMotionDomLevel(motion)}</output>;
}

describe("motionDomLevel", () => {
  it("级别名直接映射;自定义预设与未知名字在 CSS 里按 default", () => {
    registerMotionPreset("dom-brand", MOTION_PRESETS.default);
    expect(motionDomLevel("none")).toBe("none");
    expect(motionDomLevel("subtle")).toBe("subtle");
    expect(motionDomLevel("default")).toBe("default");
    expect(motionDomLevel("dom-brand")).toBe("default");
    expect(motionDomLevel("typo")).toBe("default");
  });

  it("组件 motion 属性优先;未注册的名字与对象回退到级别", () => {
    expect(motionDomLevel("default", "none")).toBe("none");
    expect(motionDomLevel("none", "subtle")).toBe("subtle");
    expect(motionDomLevel("subtle", "typo")).toBe("subtle");
    expect(motionDomLevel("none", { duration: 1 })).toBe("none");
  });
});

describe("MotionPolicy DOM 标记", () => {
  it("display: contents 包裹带 data-easy-motion,子树读到同一档位", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <DomProbe />
      </MotionPolicy>,
    );
    const wrapper = view.host.querySelector<HTMLElement>("[data-part='motion-policy']");
    expect(wrapper?.getAttribute(MOTION_DOM_ATTRIBUTE)).toBe("subtle");
    expect(wrapper?.style.display).toBe("contents");
    expect(view.host.querySelector("[data-part='dom-probe']")?.textContent).toBe("subtle");
  });

  it("SSR 输出就带包裹标记(水合前 CSS 已按档位走)", () => {
    const html = renderToString(
      <MotionPolicy level="none">
        <span>body</span>
      </MotionPolicy>,
    );
    expect(html).toContain('data-easy-motion="none"');
  });

  it("最外层镜像到 <html>,内层不覆盖,卸载后移除", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <MotionPolicy level="default">
          <span />
        </MotionPolicy>
      </MotionPolicy>,
    );
    expect(htmlLevel()).toBe("none");
    const wrappers = view.host.querySelectorAll("[data-part='motion-policy']");
    expect(Array.from(wrappers, (w) => w.getAttribute(MOTION_DOM_ATTRIBUTE))).toEqual(["none", "default"]);
    await view.unmount();
    view = null;
    expect(htmlLevel()).toBeNull();
  });

  it("档位切换同步到 <html>;全部卸载后还原宿主原来写的值", async () => {
    document.documentElement.setAttribute(MOTION_DOM_ATTRIBUTE, "subtle");
    view = await mount(<MotionPolicy level="default">x</MotionPolicy>);
    expect(htmlLevel()).toBe("default");
    await view.rerender(<MotionPolicy level="none">x</MotionPolicy>);
    expect(htmlLevel()).toBe("none");
    await view.unmount();
    view = null;
    expect(htmlLevel()).toBe("subtle");
  });

  it("省略 level 沿用外层;没有外层时为 default", async () => {
    view = await mount(
      <MotionPolicy>
        <DomProbe />
      </MotionPolicy>,
    );
    expect(htmlLevel()).toBe("default");
    expect(view.host.querySelector("[data-part='dom-probe']")?.textContent).toBe("default");
  });

  it("mirrorToDocument=false 只作用于子树;wrapper=false 不渲染包裹", async () => {
    view = await mount(
      <MotionPolicy level="none" mirrorToDocument={false} wrapper={false}>
        <DomProbe />
      </MotionPolicy>,
    );
    expect(htmlLevel()).toBeNull();
    expect(view.host.querySelector("[data-part='motion-policy']")).toBeNull();
    expect(view.host.querySelector("[data-part='dom-probe']")?.textContent).toBe("none");
  });
});

function DocumentProbe() {
  return <output data-part="doc-probe">{useDocumentMotionLevel() ?? "unset"}</output>;
}

describe("<html> 镜像订阅(给最外层 Policy 之上的 Provider 用)", () => {
  it("quieterMotionLevel 取更安静的一方", () => {
    expect(quieterMotionLevel("default", null)).toBe("default");
    expect(quieterMotionLevel("default", "none")).toBe("none");
    expect(quieterMotionLevel("subtle", "default")).toBe("subtle");
    expect(quieterMotionLevel("none", "subtle")).toBe("none");
    expect(quieterMotionLevel("default", "subtle")).toBe("subtle");
  });

  it("下层 Policy 写入镜像后,上层组件读到更新后的档位", async () => {
    view = await mount(
      <>
        <DocumentProbe />
        <MotionPolicy level="none">
          <span />
        </MotionPolicy>
      </>,
    );
    expect(view.host.querySelector("[data-part='doc-probe']")?.textContent).toBe("none");
    await view.rerender(<DocumentProbe />);
    expect(view.host.querySelector("[data-part='doc-probe']")?.textContent).toBe("unset");
  });
});
