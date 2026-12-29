// @vitest-environment happy-dom
/**
 * 用户风险:列表 / 卡片里的错误渲染成整页(h1 + 360px 高),读屏听到第二个页面标题,版面被撑开。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { AppErrorState } from "./app-error-state";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("AppErrorState size", () => {
  it("缺省 section(与 EmptyState 同一缺省):h2,无 h1 与 360px 最小高", async () => {
    view = await mount(<AppErrorState kind="notFound" title="页面不存在" testId="app-error-state" />);
    const root = byTestId(view.host, "app-error-state");
    expect(root.dataset.size).toBe("section");
    expect(root.classList.contains("min-h-90")).toBe(false);
    expect(root.querySelector("h1")).toBeNull();
    expect(root.querySelector("h2")?.textContent).toBe("页面不存在");
  });

  it("size=\"page\":h1 + 360px 最小高", async () => {
    view = await mount(<AppErrorState kind="notFound" size="page" title="页面不存在" testId="app-error-state" />);
    const root = byTestId(view.host, "app-error-state");
    expect(root.dataset.size).toBe("page");
    expect(root.classList.contains("min-h-90")).toBe(true);
    expect(root.querySelector("h1")?.textContent).toBe("页面不存在");
  });

  it("section 用 h2、compact 用 h3,都不带 h1 与 360px 最小高", async () => {
    view = await mount(
      <>
        <AppErrorState kind="unexpected" title="区块失败" size="section" testId="s" />
        <AppErrorState kind="unexpected" title="列表失败" size="compact" testId="c" />
      </>,
    );
    for (const [id, tag] of [["s", "H2"], ["c", "H3"]] as const) {
      const root = byTestId(view.host, id);
      expect(root.querySelector("h1")).toBeNull();
      expect(root.classList.contains("min-h-90")).toBe(false);
      expect(root.querySelector("h2, h3")?.tagName).toBe(tag);
    }
  });

  it("headingLevel 覆盖缺省层级", async () => {
    view = await mount(<AppErrorState kind="forbidden" title="无权限" size="section" headingLevel={4} testId="app-error-state" />);
    expect(byTestId(view.host, "app-error-state").querySelector("h4")?.textContent).toBe("无权限");
  });
});

describe("AppErrorState 圆标(0.34:库 Icon,不再是 ASCII 「!」)", () => {
  it.each([
    ["unexpected", "alertCircle", "--signal-ink"],
    ["resourceUnavailable", "alertTriangle", "--status-pending-ink"],
    ["unreachable", "alertTriangle", "--status-pending-ink"],
  ] as const)("%s → %s,颜色走浅底上的 %s 档(图形 ≥ 3:1)", async (kind, glyph, ink) => {
    view = await mount(<AppErrorState kind={kind} title="t" testId="e" />);
    const badge = byTestId(view.host, "e-icon");
    expect(badge.getAttribute("aria-hidden")).toBe("true");
    expect(badge.querySelector("svg")?.getAttribute("data-icon")).toBe(glyph);
    expect(badge.className).toContain(`text-[rgb(var(${ink}))]`);
    expect(badge.textContent).toBe("");
  });

  it("尺寸:page / section 20px 图标,compact 16px", async () => {
    view = await mount(
      <>
        <AppErrorState kind="notFound" title="t" size="page" testId="p" />
        <AppErrorState kind="notFound" title="t" size="section" testId="s" />
        <AppErrorState kind="notFound" title="t" size="compact" testId="c" />
      </>,
    );
    expect(byTestId(view.host, "p-icon").querySelector("svg")?.getAttribute("width")).toBe("20");
    expect(byTestId(view.host, "s-icon").querySelector("svg")?.getAttribute("width")).toBe("20");
    expect(byTestId(view.host, "c-icon").querySelector("svg")?.getAttribute("width")).toBe("16");
  });
});

describe("AppErrorState hideCode", () => {
  it("缺省显示状态码小标;hideCode 只隐藏数字,图标与标题仍在", async () => {
    view = await mount(
      <>
        <AppErrorState kind="forbidden" title="无权访问" testId="a" />
        <AppErrorState kind="auth" title="需要登录" testId="b" hideCode />
      </>,
    );
    expect(byTestId(view.host, "a").textContent).toContain("403");
    const hidden = byTestId(view.host, "b");
    expect(hidden.textContent).not.toContain("401");
    expect(hidden.textContent).toContain("需要登录");
    expect(byTestId(view.host, "b-icon").querySelector("svg")).not.toBeNull();
  });
});
