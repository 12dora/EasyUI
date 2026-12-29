// @vitest-environment happy-dom
/**
 * 用户风险:设计稿有问题却找不到在哪;点「N 个问题」跳到的不是第一个;
 * 点按钮冒泡到画布把选区清掉;读屏听不到问题从 0 变成 N。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { IssueList, type PathIssue } from "./issue-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const ISSUES: PathIssue[] = [
  { path: "fields.2.label", message: "请填写名称" },
  { path: "title", message: "请填写标题" },
];

describe("IssueList", () => {
  it("点按钮以第一条问题回调 onJump,且不冒泡到画布", async () => {
    const onJump = vi.fn();
    const onCanvasClick = vi.fn();
    view = await mount(
      <div onClick={onCanvasClick}>
        <IssueList issues={ISSUES} onJump={onJump} testId="issues" />
      </div>,
    );
    const jump = byTestId(view.host, "issues-jump");
    expect(jump.textContent).toBe("2 个问题");
    expect(jump.getAttribute("title")).toBe("定位到第一个问题");
    await click(jump);
    expect(onJump).toHaveBeenCalledWith(ISSUES[0]);
    expect(onCanvasClick).not.toHaveBeenCalled();
  });

  it("没有问题时不渲染按钮,播报区仍挂着;0 → N 时播报条数", async () => {
    view = await mount(<IssueList issues={[]} onJump={() => undefined} testId="issues" />);
    expect(view.host.querySelector("[data-test-id='issues-jump']")).toBeNull();
    const live = byTestId(view.host, "issues-live");
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("");
    await view.rerender(<IssueList issues={ISSUES} onJump={() => undefined} testId="issues" />);
    expect(byTestId(view.host, "issues-live").textContent).toBe("2 个问题");
  });

  it("英文目录与 labels 覆盖", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <IssueList issues={ISSUES.slice(0, 1)} onJump={() => undefined} testId="issues" />
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "issues-jump").textContent).toBe("1 issue");
    await view.rerender(<IssueList issues={ISSUES} onJump={() => undefined} labels={{ summary: (n) => `${n} errors` }} testId="issues" />);
    expect(byTestId(view.host, "issues-jump").textContent).toBe("2 errors");
  });
});
