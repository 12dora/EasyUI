// @vitest-environment happy-dom
/**
 * 用户风险:无权限被画成 404(用户以为页面不存在而不是去申请权限);`PageState` 必须能表达 not-found 与 forbidden / auth。
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { PageState } from "./page-state";
import { SkeletonDelayProvider } from "./skeleton-delay";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(true));
afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 骨架延迟置 0:断言骨架时不等 200ms。 */
const instant = (node: ReactNode) => <SkeletonDelayProvider delayMs={0}>{node}</SkeletonDelayProvider>;

describe("PageState kind", () => {
  it("没有 loading / error / kind:渲染 children", async () => {
    view = await mount(<PageState testId="pg"><span data-test-id="body">正文</span></PageState>);
    expect(byTestId(view.host, "body").textContent).toBe("正文");
    expect(view.host.querySelector("[data-error-kind]")).toBeNull();
  });

  it("kind=notFound:404 兜底态,标题 / 说明来自 title / description,整页尺寸(h1)", async () => {
    view = await mount(
      <PageState kind="notFound" title="合同不存在" description="可能已被删除。" testId="pg">
        <span data-test-id="body" />
      </PageState>,
    );
    const root = byTestId(view.host, "pg-error");
    expect(root.getAttribute("data-error-kind")).toBe("notFound");
    expect(root.dataset.size).toBe("page");
    expect(root.textContent).toContain("404");
    expect(root.querySelector("h1")?.textContent).toBe("合同不存在");
    expect(root.textContent).toContain("可能已被删除。");
    expect(view.host.querySelector("[data-test-id='body']")).toBeNull();
  });

  it("kind=forbidden / auth:显示 403 / 401,不再是 404", async () => {
    view = await mount(<PageState kind="forbidden" title="无权访问" testId="pg"><span /></PageState>);
    const root = byTestId(view.host, "pg-error");
    expect(root.getAttribute("data-error-kind")).toBe("forbidden");
    expect(root.textContent).toContain("403");
    expect(root.textContent).not.toContain("404");
    await view.unmount();
    view = await mount(<PageState kind="auth" title="需要登录" testId="pg"><span /></PageState>);
    expect(byTestId(view.host, "pg-error").textContent).toContain("401");
  });

  it("优先级:error > kind > loading;fallbackActions 在兜底态上方", async () => {
    view = await mount(
      instant(
        <PageState loading error="出错" kind="forbidden" title="无权" fallbackActions={<button type="button" data-test-id="back">返回</button>} testId="pg">
          <span />
        </PageState>,
      ),
    );
    expect(byTestId(view.host, "pg-error").getAttribute("data-error-kind")).toBe("unexpected");
    expect(view.host.querySelector("[data-test-id='pg-loading']")).toBeNull();
    expect(byTestId(view.host, "back")).not.toBeNull();
    await view.rerender(
      instant(
        <PageState loading kind="forbidden" title="无权" testId="pg">
          <span />
        </PageState>,
      ),
    );
    expect(byTestId(view.host, "pg-error").getAttribute("data-error-kind")).toBe("forbidden");
    expect(view.host.querySelector("[data-test-id='pg-loading']")).toBeNull();
  });

  it("重新请求:错误仍在时 loading 不遮住错误;错误清除后才显示骨架,完成后显示 children", async () => {
    view = await mount(instant(<PageState loading error="加载失败" testId="pg"><span data-test-id="body" /></PageState>));
    expect(byTestId(view.host, "pg-error").getAttribute("data-error-kind")).toBe("unexpected");
    await view.rerender(instant(<PageState loading testId="pg"><span data-test-id="body" /></PageState>));
    expect(byTestId(view.host, "pg-loading")).not.toBeNull();
    await view.rerender(instant(<PageState testId="pg"><span data-test-id="body" /></PageState>));
    expect(byTestId(view.host, "body")).not.toBeNull();
  });
});

const body = <span data-test-id="body">正文</span>;
const state = (props: { loading?: boolean; error?: string; actions?: boolean }, delayMs = 0) => (
  <SkeletonDelayProvider delayMs={delayMs}>
    <PageState
      loading={props.loading}
      error={props.error}
      fallbackActions={props.actions ? <button type="button" data-test-id="back">返回</button> : undefined}
      testId="pg"
    >
      {body}
    </PageState>
  </SkeletonDelayProvider>
);
const surface = (host: HTMLElement) => host.querySelector<HTMLElement>(".easy-async-state");

describe("PageState transitions", () => {
  it("加载 → 内容:先淡出骨架,再淡入内容,不是同帧硬切", async () => {
    installReducedMotion(false);
    view = await mount(state({ loading: true }));
    expect(byTestId(view.host, "pg-loading")).not.toBeNull();
    await view.rerender(state({}));
    expect(surface(view.host)?.dataset.asyncPhase).toBe("out");
    expect(view.host.querySelector("[data-test-id='body']")).toBeNull();
    await settle(400);
    expect(surface(view.host)?.dataset.asyncState).toBe("ready");
    expect(byTestId(view.host, "body").textContent).toBe("正文");
  });

  it("加载 → 出错 → 内容 都走同一个淡入淡出外壳", async () => {
    installReducedMotion(false);
    view = await mount(state({ loading: true }));
    const shell = surface(view.host);
    await view.rerender(state({ error: "加载失败" }));
    await settle(400);
    expect(surface(view.host)).toBe(shell);
    expect(byTestId(view.host, "pg-error").getAttribute("data-error-kind")).toBe("unexpected");
    await view.rerender(state({}));
    await settle(400);
    expect(surface(view.host)).toBe(shell);
    expect(byTestId(view.host, "body")).not.toBeNull();
  });

  it("首屏内容不播淡入;外壳处于 steady", async () => {
    installReducedMotion(false);
    view = await mount(state({}));
    expect(surface(view.host)?.dataset.asyncPhase).toBe("steady");
    expect(byTestId(view.host, "body")).not.toBeNull();
  });

  it("减少动态:加载 → 内容同一次渲染里切换", async () => {
    view = await mount(state({ loading: true }));
    await view.rerender(state({}));
    expect(byTestId(view.host, "body")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='pg-loading']")).toBeNull();
    expect(surface(view.host)?.dataset.asyncPhase).toBe("steady");
  });

  it("首次加载的骨架延迟:延迟内骨架已挂载但不可见(占住版式),兜底操作立即在;过了延迟才显示", async () => {
    view = await mount(state({ loading: true, actions: true }, 60));
    const skeleton = () => view?.host.querySelector<HTMLElement>("[data-part='page-skeleton']");
    expect(byTestId(view.host, "pg-loading")).not.toBeNull();
    expect(skeleton()?.style.visibility).toBe("hidden");
    expect(skeleton()?.getAttribute("aria-hidden")).toBe("true");
    expect(byTestId(view.host, "back")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='body']")).toBeNull();
    await settle(90);
    expect(skeleton()?.style.visibility).toBe("");
    expect(skeleton()?.hasAttribute("aria-hidden")).toBe(false);
    expect(skeleton()?.className).toContain("easy-motion-fade");
  });

  it("快于延迟的首次加载:直接换成内容,不为看不见的骨架播淡出", async () => {
    installReducedMotion(false);
    view = await mount(state({ loading: true }, 60));
    await view.rerender(state({}, 60));
    expect(byTestId(view.host, "body")).not.toBeNull();
    expect(surface(view.host)?.dataset.asyncPhase).toBe("steady");
    expect(view.host.querySelector("[data-test-id='pg-loading']")).toBeNull();
  });

  it("已有内容时重新加载:延迟内保持原内容(不塌陷、不出骨架),快速返回全程不闪", async () => {
    installReducedMotion(false);
    view = await mount(state({}, 60));
    await view.rerender(state({ loading: true }, 60));
    expect(byTestId(view.host, "body")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='pg-loading']")).toBeNull();
    await view.rerender(state({}, 60));
    await settle(90);
    expect(byTestId(view.host, "body")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='pg-loading']")).toBeNull();
    expect(surface(view.host)?.dataset.asyncPhase).toBe("steady");
  });

  it("已有内容时重新加载超过延迟:才切到骨架", async () => {
    installReducedMotion(false);
    view = await mount(state({}, 40));
    await view.rerender(state({ loading: true }, 40));
    // 延迟 → 淡出 → 换内容是三段链式计时器,act 只在退出时冲刷更新,逐段推进。
    for (let step = 0; step < 6; step += 1) await settle(60);
    expect(byTestId(view.host, "pg-loading")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='body']")).toBeNull();
  });

  it("淡出期间旧内容 inert + aria-hidden,新内容就绪后恢复", async () => {
    installReducedMotion(false);
    view = await mount(state({ loading: true }));
    await view.rerender(state({}));
    expect(surface(view.host)?.dataset.asyncPhase).toBe("out");
    expect(surface(view.host)?.hasAttribute("inert")).toBe(true);
    expect(surface(view.host)?.getAttribute("aria-hidden")).toBe("true");
    await settle(400);
    expect(surface(view.host)?.hasAttribute("inert")).toBe(false);
    expect(surface(view.host)?.hasAttribute("aria-hidden")).toBe(false);
  });

  it("className 转给状态切换外壳:多个 children 能沿用父级的 ui-stack 间距", async () => {
    view = await mount(
      <PageState className="ui-stack-lg" testId="pg">
        <span data-test-id="a" />
        <span data-test-id="b" />
      </PageState>,
    );
    const shell = surface(view.host);
    expect(shell?.className.split(/\s+/)).toEqual(expect.arrayContaining(["easy-async-state", "ui-stack-lg"]));
    expect(shell?.contains(byTestId(view.host, "a"))).toBe(true);
    await view.rerender(<PageState testId="pg"><span data-test-id="a" /></PageState>);
    expect(surface(view.host)?.className).not.toContain("ui-stack-lg");
  });
});
