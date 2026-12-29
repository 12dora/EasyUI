// @vitest-environment happy-dom
/**
 * 用户风险:某个组件渲染时抛错,整页白屏且没人知道。边界必须把崩溃圈在局部、
 * 显示宿主给的兜底内容、允许重试/随路由复位,并把错误交给上报器。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ErrorBoundary } from "./error-boundary";
import { ErrorReporterProvider } from "./error-reporter";
import type { ErrorReport } from "./report";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let thrown: unknown = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  thrown = null;
});

function Maybe() {
  if (thrown !== null) throw thrown;
  return <p data-test-id="content">ok</p>;
}

describe("ErrorBoundary 兜底", () => {
  it("正常时透传 children,不渲染 fallback", async () => {
    view = await mount(
      <ErrorBoundary fallback={<p data-test-id="fallback">fb</p>}>
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "content").textContent).toBe("ok");
    expect(view.host.querySelector("[data-test-id='fallback']")).toBeNull();
  });

  it("抛错时渲染节点形式的 fallback,不影响边界外的内容", async () => {
    thrown = new Error("render failed");
    view = await mount(
      <div>
        <p data-test-id="outside">outside</p>
        <ErrorBoundary fallback={<p data-test-id="fallback">fb</p>}>
          <Maybe />
        </ErrorBoundary>
      </div>,
    );
    expect(byTestId(view.host, "fallback").textContent).toBe("fb");
    expect(byTestId(view.host, "outside").textContent).toBe("outside");
    expect(view.host.querySelector("[data-test-id='content']")).toBeNull();
  });

  it("render 函数形式拿到 error 与 reset", async () => {
    thrown = new Error("render failed");
    view = await mount(
      <ErrorBoundary
        fallback={({ error, reset }) => (
          <button type="button" data-test-id="retry" onClick={reset}>
            {error.message}
          </button>
        )}
      >
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "retry").textContent).toBe("render failed");
  });

  it("非 Error 的 throw 也会被包成 Error 交给 fallback", async () => {
    thrown = "plain string";
    view = await mount(
      <ErrorBoundary fallback={({ error }) => <p data-test-id="fb">{`${error instanceof Error}:${error.message}`}</p>}>
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "fb").textContent).toBe("true:plain string");
  });
});

describe("复位", () => {
  it("reset() 清除错误态并重新渲染 children", async () => {
    thrown = new Error("once");
    view = await mount(
      <ErrorBoundary
        fallback={({ reset }) => (
          <button type="button" data-test-id="retry" onClick={reset}>
            retry
          </button>
        )}
      >
        <Maybe />
      </ErrorBoundary>,
    );
    thrown = null;
    await click(byTestId(view.host, "retry"));
    expect(byTestId(view.host, "content").textContent).toBe("ok");
  });

  it("reset 后仍然出错则再次进入 fallback", async () => {
    thrown = new Error("persistent");
    view = await mount(
      <ErrorBoundary
        fallback={({ reset }) => (
          <button type="button" data-test-id="retry" onClick={reset}>
            retry
          </button>
        )}
      >
        <Maybe />
      </ErrorBoundary>,
    );
    await click(byTestId(view.host, "retry"));
    expect(byTestId(view.host, "retry")).toBeTruthy();
  });

  it("resetKeys 变化时自动复位,不变则保持 fallback", async () => {
    thrown = new Error("route crash");
    const tree = (key: string) => (
      <ErrorBoundary resetKeys={[key]} fallback={<p data-test-id="fallback">fb</p>}>
        <Maybe />
      </ErrorBoundary>
    );
    view = await mount(tree("/a"));
    thrown = null;
    await view.rerender(tree("/a"));
    expect(byTestId(view.host, "fallback")).toBeTruthy();
    await view.rerender(tree("/b"));
    expect(byTestId(view.host, "content").textContent).toBe("ok");
  });

  it("出错的同一次提交里 resetKeys 也变了,不会立刻把 fallback 清掉", async () => {
    const tree = (key: string) => (
      <ErrorBoundary resetKeys={[key]} fallback={<p data-test-id="fallback">fb</p>}>
        <Maybe />
      </ErrorBoundary>
    );
    view = await mount(tree("/a"));
    thrown = new Error("crash on navigate");
    await view.rerender(tree("/b"));
    expect(byTestId(view.host, "fallback")).toBeTruthy();
  });
});

describe("上报与回调", () => {
  it("onError 收到 Error 与 componentStack", async () => {
    thrown = new Error("hook me");
    const onError = vi.fn();
    view = await mount(
      <ErrorBoundary fallback={null} onError={onError}>
        <Maybe />
      </ErrorBoundary>,
    );
    expect(onError).toHaveBeenCalledTimes(1);
    const [error, info] = onError.mock.calls[0] as [Error, { componentStack?: string }];
    expect(error.message).toBe("hook me");
    expect(info.componentStack).toContain("Maybe");
  });

  it("onError 自己抛错不会让边界崩掉", async () => {
    thrown = new Error("x");
    view = await mount(
      <ErrorBoundary
        fallback={<p data-test-id="fallback">fb</p>}
        onError={() => {
          throw new Error("handler bug");
        }}
      >
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "fallback")).toBeTruthy();
  });

  it("在 ErrorReporterProvider 下以 source=boundary 上报,带 componentStack", async () => {
    thrown = new TypeError("widget crashed");
    const reports: ErrorReport[] = [];
    view = await mount(
      <ErrorReporterProvider appVersion="1" sink={(report) => void reports.push(report)} captureGlobal={false}>
        <ErrorBoundary fallback={null}>
          <Maybe />
        </ErrorBoundary>
      </ErrorReporterProvider>,
    );
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ name: "TypeError", message: "widget crashed", source: "boundary" });
    expect(reports[0]?.componentStack).toContain("Maybe");
  });

  it("错误带 digest(服务端组件错误)时随同一条报告上报", async () => {
    thrown = Object.assign(new Error("server failed"), { digest: "d-42" });
    const reports: ErrorReport[] = [];
    view = await mount(
      <ErrorReporterProvider appVersion="1" sink={(report) => void reports.push(report)} captureGlobal={false}>
        <ErrorBoundary fallback={null}>
          <Maybe />
        </ErrorBoundary>
      </ErrorReporterProvider>,
    );
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ source: "boundary", digest: "d-42" });
    expect(reports[0]?.componentStack).toContain("Maybe");
  });

  it("digest 的读取本身抛错时照常上报与兜底", async () => {
    thrown = Object.defineProperty(new Error("hostile"), "digest", { get: () => { throw new Error("no digest for you"); } });
    const reports: ErrorReport[] = [];
    view = await mount(
      <ErrorReporterProvider appVersion="1" sink={(report) => void reports.push(report)} captureGlobal={false}>
        <ErrorBoundary fallback={<span data-test-id="fallback">x</span>}>
          <Maybe />
        </ErrorBoundary>
      </ErrorReporterProvider>,
    );
    expect(byTestId(view.host, "fallback")).toBeTruthy();
    expect(reports).toHaveLength(1);
    expect(reports[0]?.digest).toBeUndefined();
  });

  it("没有 Provider 也不崩:fallback 照常显示", async () => {
    thrown = new Error("no provider");
    view = await mount(
      <ErrorBoundary fallback={<p data-test-id="fallback">fb</p>}>
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "fallback")).toBeTruthy();
  });
});

describe("shouldCatch 与框架控制流错误", () => {
  const redirect = () => Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });

  it("默认重抛 Next 控制流错误:内层不兜底、不 onError、不上报,交给外层", async () => {
    thrown = redirect();
    const innerOnError = vi.fn();
    const outerOnError = vi.fn();
    const reports: ErrorReport[] = [];
    view = await mount(
      <ErrorReporterProvider appVersion="1" sink={(report) => void reports.push(report)} captureGlobal={false}>
        {/* 外层显式接住,模拟「框架/上层」处理控制流错误 */}
        <ErrorBoundary fallback={<p data-test-id="outer">outer</p>} shouldCatch={() => true} onError={outerOnError}>
          <ErrorBoundary fallback={<p data-test-id="inner">inner</p>} onError={innerOnError}>
            <Maybe />
          </ErrorBoundary>
        </ErrorBoundary>
      </ErrorReporterProvider>,
    );
    expect(view.host.querySelector("[data-test-id='inner']")).toBeNull();
    expect(byTestId(view.host, "outer")).toBeTruthy();
    expect(innerOnError).not.toHaveBeenCalled();
    expect(outerOnError).toHaveBeenCalledTimes(1);
    expect(reports).toHaveLength(1);
  });

  it("自定义 shouldCatch 返回 false 时重抛,普通错误照常接住", async () => {
    class Fatal extends Error {}
    thrown = new Fatal("fatal");
    const shouldCatch = (error: unknown) => !(error instanceof Fatal);
    view = await mount(
      <ErrorBoundary fallback={<p data-test-id="outer">outer</p>}>
        <ErrorBoundary fallback={<p data-test-id="inner">inner</p>} shouldCatch={shouldCatch}>
          <Maybe />
        </ErrorBoundary>
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "outer")).toBeTruthy();
    await view.unmount();

    thrown = new Error("ordinary");
    view = await mount(
      <ErrorBoundary fallback={<p data-test-id="outer">outer</p>}>
        <ErrorBoundary fallback={<p data-test-id="inner">inner</p>} shouldCatch={shouldCatch}>
          <Maybe />
        </ErrorBoundary>
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "inner")).toBeTruthy();
  });

  it("自定义 shouldCatch 返回 true 可以接住控制流错误", async () => {
    thrown = redirect();
    view = await mount(
      <ErrorBoundary fallback={<p data-test-id="inner">inner</p>} shouldCatch={() => true}>
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "inner")).toBeTruthy();
  });

  it("shouldCatch 自己抛错时按接住处理", async () => {
    thrown = new Error("x");
    view = await mount(
      <ErrorBoundary
        fallback={<p data-test-id="inner">inner</p>}
        shouldCatch={() => {
          throw new Error("predicate bug");
        }}
      >
        <Maybe />
      </ErrorBoundary>,
    );
    expect(byTestId(view.host, "inner")).toBeTruthy();
  });
});
