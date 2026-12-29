// @vitest-environment happy-dom
/**
 * 用户风险:同一纸面挂着两个工具栏时,卸掉一个就把另一个仍要给出的「未就绪」提示清掉;
 * 外部工具栏挂载时纸面 ref 还没就位,卸载时清错了纸面,留下过期提示。
 */
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { PrintToolbar } from "./print-toolbar";
import { clearPrintStatuses, getPrintStatus } from "./print-status";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  clearPrintStatuses();
  document.body.replaceChildren();
});

/** 页里一份必需部件已失败的纸面:点「打印」即被拦下。 */
function blockedSheet(): HTMLElement {
  const sheet = document.createElement("article");
  sheet.innerHTML = '<div data-print-required="true" data-print-blocked="watermark"></div>';
  document.body.append(sheet);
  return sheet;
}

function statusOf(testId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-test-id='${testId}-print-status']`);
}

async function pressPrint(testId: string): Promise<void> {
  await click(document.querySelector(`[data-test-id='${testId}-print']`)!);
  await settle(10);
}

function Toolbars({ sheetRef, withFirst }: { sheetRef: { current: HTMLElement | null }; withFirst: boolean }) {
  return (
    <>
      {withFirst ? <PrintToolbar title="单据" ready testId="a" locale="zh-CN" close={false} sheetRef={sheetRef} /> : null}
      <PrintToolbar title="单据" ready testId="b" locale="zh-CN" close={false} sheetRef={sheetRef} />
    </>
  );
}

describe("工具栏的打印提示随纸面与打印动作的生命周期", () => {
  it("同一纸面两个工具栏:卸掉一个,另一个的「未就绪」提示保留;都卸掉才清掉", async () => {
    const sheetRef = { current: blockedSheet() };
    view = await mount(<Toolbars sheetRef={sheetRef} withFirst />);
    await pressPrint("a");
    await pressPrint("b");
    expect(statusOf("b")?.dataset.reason).toBe("watermark");
    await view.rerender(<Toolbars sheetRef={sheetRef} withFirst={false} />);
    expect(statusOf("b")?.dataset.reason).toBe("watermark");
    expect(getPrintStatus(sheetRef.current)).toEqual({ kind: "blocked", reason: "watermark" });
    await view.unmount();
    view = null;
    expect(getPrintStatus(sheetRef.current)).toEqual({ kind: "idle" });
  });

  it("外部工具栏挂载时纸面 ref 还是空的:点击按实际纸面记提示,卸载时清的也是这份纸面", async () => {
    const sheetRef: { current: HTMLElement | null } = { current: null };
    view = await mount(<PrintToolbar title="单据" ready testId="ext" locale="zh-CN" close={false} sheetRef={sheetRef} />);
    const sheet = blockedSheet();
    sheetRef.current = sheet;
    await pressPrint("ext");
    expect(getPrintStatus(sheet)).toEqual({ kind: "blocked", reason: "watermark" });
    expect(statusOf("ext")?.dataset.reason).toBe("watermark");
    expect(getPrintStatus(document.body)).toEqual({ kind: "idle" });
    await view.unmount();
    view = null;
    expect(getPrintStatus(sheet)).toEqual({ kind: "idle" });
  });
});
