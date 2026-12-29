// @vitest-environment happy-dom
/**
 * 用户风险:详情 / 表单 / 左右分栏页加载时一律显示列表骨架,数据到达后整页版式跳变;
 * 各形态须有可区分的结构,且仍然是可被读屏识别的忙碌区。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PageLoadingSkeleton, type PageLoadingVariant } from "./page-loading";
import { PageState } from "./page-state";
import { SkeletonDelayProvider } from "./skeleton-delay";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const VARIANTS: PageLoadingVariant[] = ["list", "detail", "form", "split"];

function counts(root: HTMLElement) {
  return {
    rows: root.querySelectorAll("[data-skeleton-row]").length,
    cards: root.querySelectorAll("[data-skeleton-card]").length,
    fields: root.querySelectorAll("[data-skeleton-field]").length,
  };
}

describe("PageLoadingSkeleton variants", () => {
  it("缺省 = list:表格行骨架", async () => {
    view = await mount(<PageLoadingSkeleton testId="sk" />);
    expect(counts(byTestId(view.host, "sk"))).toEqual({ rows: 6, cards: 0, fields: 0 });
  });

  it.each(VARIANTS)("%s:aria-busy + testId,首个子节点是页头骨架", async (variant) => {
    view = await mount(<PageLoadingSkeleton variant={variant} testId="sk" />);
    const root = byTestId(view.host, "sk");
    expect(root.getAttribute("aria-busy")).toBe("true");
    expect(root.querySelector("header")).not.toBeNull();
    expect(root.querySelector(".animate-shimmer")).not.toBeNull();
  });

  it("detail:多张描述列表卡,没有表格行", async () => {
    view = await mount(<PageLoadingSkeleton variant="detail" testId="sk" />);
    const found = counts(byTestId(view.host, "sk"));
    expect(found.rows).toBe(0);
    expect(found.cards).toBeGreaterThanOrEqual(2);
    expect(found.cards).toBeLessThanOrEqual(3);
  });

  it("form:一张卡 + 宽屏两列字段行,没有分栏", async () => {
    view = await mount(<PageLoadingSkeleton variant="form" testId="sk" />);
    const root = byTestId(view.host, "sk");
    expect(root.querySelector("[data-skeleton-body='form']")).not.toBeNull();
    expect(root.querySelector("[class*='ws-lg:grid-cols-2']")).not.toBeNull();
    expect(root.querySelector("[data-skeleton-body='split']")).toBeNull();
    expect(counts(root).fields).toBeGreaterThan(0);
  });

  it("split:左表单卡 + 右汇总卡,与 SplitPane document 同一断点和侧栏宽", async () => {
    view = await mount(<PageLoadingSkeleton variant="split" testId="sk" />);
    const root = byTestId(view.host, "sk");
    const grid = root.querySelector("[data-skeleton-body='split']");
    expect(grid?.className).toContain("ws-lg:grid-cols-[minmax(0,1fr)_22rem]");
    expect(grid?.querySelector("[data-skeleton-card='main']")).not.toBeNull();
    expect(grid?.querySelector("[data-skeleton-card='side']")).not.toBeNull();
  });

  it("四种形态的结构互不相同", async () => {
    const signatures = new Set<string>();
    for (const variant of VARIANTS) {
      view = await mount(<PageLoadingSkeleton variant={variant} testId="sk" />);
      signatures.add(byTestId(view.host, "sk").innerHTML.replace(/\s+/g, " "));
      await view.unmount();
      view = null;
    }
    expect(signatures.size).toBe(VARIANTS.length);
  });
});

describe("PageState loadingVariant", () => {
  it("loading 时把 loadingVariant 传给骨架", async () => {
    view = await mount(
      <SkeletonDelayProvider delayMs={0}>
        <PageState loading loadingVariant="split" testId="pg">
          <span />
        </PageState>
      </SkeletonDelayProvider>,
    );
    const root = byTestId(view.host, "pg-loading");
    expect(root.querySelector("[data-skeleton-body='split']")).not.toBeNull();
  });

  it("不给 loadingVariant:仍是列表骨架", async () => {
    view = await mount(
      <SkeletonDelayProvider delayMs={0}>
        <PageState loading testId="pg">
          <span />
        </PageState>
      </SkeletonDelayProvider>,
    );
    expect(counts(byTestId(view.host, "pg-loading")).rows).toBe(6);
  });
});
