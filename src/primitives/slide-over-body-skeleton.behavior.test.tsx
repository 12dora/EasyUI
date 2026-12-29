// @vitest-environment happy-dom
/**
 * 用户风险:侧滑 / 区块等数据时只有空白,读屏用户不知道在加载;或骨架高度与正文不一致,正文挂上时面板高度跳动。
 * 核对:读屏名按语言取(可覆盖);给 minHeight 画同高块并立即出现;不给画文字条;SlideOver 的 deferBody 仍用它。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { SkeletonDelayProvider } from "./skeleton-delay";
import { SlideOverBodySkeleton } from "./slide-over-body-skeleton";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function skeleton(): HTMLElement {
  const node = view?.host.querySelector<HTMLElement>("[data-part='slide-over-body-skeleton']");
  if (!node) throw new Error("missing skeleton");
  return node;
}

describe("SlideOverBodySkeleton", () => {
  it("minHeight:同高占位块,role=status + aria-busy,读屏名缺省「加载中」", async () => {
    view = await mount(<SlideOverBodySkeleton minHeight="20rem" testId="sk" />);
    const node = skeleton();
    expect(node.getAttribute("role")).toBe("status");
    expect(node.getAttribute("aria-busy")).toBe("true");
    expect(node.getAttribute("aria-label")).toBe("加载中");
    expect(node.style.minHeight).toBe("20rem");
    expect(node.getAttribute("data-test-id")).toBe("sk");
    expect(node.querySelector("[data-part='lines']")).toBeNull();
  });

  it("读屏名:label 覆盖 > locale > UiLocaleProvider", async () => {
    view = await mount(<SlideOverBodySkeleton minHeight={120} locale="en" />);
    expect(skeleton().getAttribute("aria-label")).toBe("Loading");
    await view.rerender(
      <UiLocaleProvider locale="en">
        <SlideOverBodySkeleton minHeight={120} />
      </UiLocaleProvider>,
    );
    expect(skeleton().getAttribute("aria-label")).toBe("Loading");
    await view.rerender(<SlideOverBodySkeleton minHeight={120} label="正在载入权限" />);
    expect(skeleton().getAttribute("aria-label")).toBe("正在载入权限");
  });

  it("不给 minHeight:画文字条,不撑最小高度", async () => {
    view = await mount(
      <SkeletonDelayProvider delayMs={0}>
        <SlideOverBodySkeleton lines={4} />
      </SkeletonDelayProvider>,
    );
    expect(skeleton().style.minHeight).toBe("");
    expect(skeleton().getAttribute("aria-label")).toBe("加载中");
    expect(skeleton().querySelectorAll("[data-part='line']")).toHaveLength(4);
  });
});
