// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { usePendingLabelRender, type PendingLabelRenderOptions } from "../antd/pending-label-render";
import { UiLocaleProvider } from "../ui-locale";
import { ActionRow } from "./action-row";
import { ActiveBadge, EnabledBadge } from "./active-badge";
import { GatedBody } from "./gated-body";
import { EmptyIllustration } from "./illustrations";
import { PageLoadingSkeleton } from "./page-loading";
import { PageState } from "./page-state";
import { PendingLabel } from "./pending-label";
import { SkeletonDelayProvider } from "./skeleton-delay";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("PendingLabel", () => {
  it("shimmers with a screen-reader loading text while the name is missing", async () => {
    view = await mount(<PendingLabel testId="p" />);
    const el = byTestId(view.host, "p");
    expect(el.getAttribute("data-part")).toBe("label-pending");
    expect(el.getAttribute("aria-busy")).toBe("true");
    expect(byTestId(view.host, "p-skeleton")).not.toBeNull();
    expect(el.querySelector(".sr-only")?.textContent).toBe("正在加载");
  });

  it("renders the name once it arrives", async () => {
    view = await mount(<PendingLabel label="华东仓" testId="p" />);
    const el = byTestId(view.host, "p");
    expect(el.textContent).toBe("华东仓");
    expect(el.querySelector("[data-part='skeleton']")).toBeNull();
  });

  it("takes labels and locale", async () => {
    view = await mount(<PendingLabel locale="en" testId="p" />);
    expect(byTestId(view.host, "p").textContent).toBe("Loading");
    await view.unmount();
    view = await mount(<PendingLabel labels={{ loading: "名称读取中" }} testId="p" />);
    expect(byTestId(view.host, "p").textContent).toBe("名称读取中");
  });
});

/** 在组件里调 hook,把 labelRender 对每组参数的返回文字渲染出来(逐个 span,便于断言)。 */
function Probe({ options, calls }: { options?: PendingLabelRenderOptions; calls: Parameters<ReturnType<typeof usePendingLabelRender>>[0][] }) {
  const render = usePendingLabelRender(options);
  return (
    <>
      {calls.map((call, index) => {
        const text = render(call);
        return (
          <span key={index} data-test-id={`out-${index}`} data-type={typeof text}>
            {text}
          </span>
        );
      })}
    </>
  );
}

async function outputs(options: PendingLabelRenderOptions | undefined, calls: Parameters<ReturnType<typeof usePendingLabelRender>>[0][], wrap?: (node: ReactNode) => ReactNode) {
  const node = <Probe options={options} calls={calls} />;
  view = await mount(<>{wrap ? wrap(node) : node}</>);
  return calls.map((_, index) => {
    const el = byTestId(view!.host, `out-${index}`);
    // 回纯文本:rc-select 的读屏播报区与 title 只认字符串,元素会让它退回原始 id(见 selectLabelText)。
    expect(el.getAttribute("data-type")).toBe("string");
    return el.textContent;
  });
}

describe("usePendingLabelRender", () => {
  it("with resolve, never returns the raw value when antd falls back to it: plain loading text instead", async () => {
    expect(await outputs({ resolve: () => null }, [{ label: "c-42", value: "c-42" }])).toEqual(["正在加载"]);
  });

  it("without resolve, an option label equal to its value is the name; a missing label is the loading text", async () => {
    expect(await outputs(undefined, [{ label: "CNY", value: "CNY" }, { label: undefined, value: "c-42" }])).toEqual(["CNY", "正在加载"]);
  });

  it("prefers resolve, then the option label; an element label is not a name", async () => {
    const calls = [
      { label: "x", value: "a" },
      { label: "乙", value: "b" },
      { label: <span>丙</span>, value: "c" },
    ];
    expect(await outputs({ resolve: (v) => (v === "a" ? "甲" : undefined) }, calls)).toEqual(["甲", "乙", "正在加载"]);
  });

  it("loading text follows UiLocaleProvider; locale / labels override", async () => {
    const pending = [{ label: undefined, value: "c-42" }];
    expect(await outputs(undefined, pending, (node) => <UiLocaleProvider locale="en">{node}</UiLocaleProvider>)).toEqual(["Loading"]);
    await view?.unmount();
    expect(await outputs({ locale: "en" }, pending)).toEqual(["Loading"]);
    await view?.unmount();
    expect(await outputs({ labels: { loading: "名称读取中" } }, pending)).toEqual(["名称读取中"]);
  });
});

describe("testId on basics", () => {
  it("PageState marks fallback parts from its testId", async () => {
    view = await mount(<SkeletonDelayProvider delayMs={0}><PageState loading testId="pg"><span /></PageState></SkeletonDelayProvider>);
    expect(byTestId(view.host, "pg-loading")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='page-loading-skeleton']")).toBeNull();
    await view.unmount();
    view = await mount(<PageState error="出错了" testId="pg"><span /></PageState>);
    expect(byTestId(view.host, "pg-error")).not.toBeNull();
    await view.unmount();
    view = await mount(<PageState kind="notFound" testId="pg"><span /></PageState>);
    expect(byTestId(view.host, "pg-error")).not.toBeNull();
  });

  it("has no hard-coded test ids without a testId", async () => {
    view = await mount(
      <>
        <PageLoadingSkeleton />
        <PageState error="出错了"><span /></PageState>
      </>,
    );
    expect(view.host.querySelector("section")?.hasAttribute("data-test-id")).toBe(false);
    expect(view.host.querySelector("[data-test-id='page-error-state']")).toBeNull();
  });

  it("forwards testId on the remaining basics", async () => {
    view = await mount(
      <>
        <PageLoadingSkeleton testId="sk" />
        <ActionRow testId="ar" left={<span />}>
          <span />
        </ActionRow>
        <GatedBody off testId="gb">
          <span />
        </GatedBody>
        <ActiveBadge active activeLabel="在用" inactiveLabel="停用" testId="ab" />
        <EnabledBadge enabled={false} enabledLabel="启用" disabledLabel="禁用" testId="eb" />
        <EmptyIllustration kind="inbox" testId="il" />
      </>,
    );
    for (const id of ["sk", "ar", "ar-left", "gb", "ab", "eb"]) expect(byTestId(view.host, id)).not.toBeNull();
    expect(view.host.querySelector("svg[data-test-id='il']")).not.toBeNull();
    expect(byTestId(view.host, "eb").textContent).toBe("禁用");
  });
});
