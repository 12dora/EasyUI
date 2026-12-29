// @vitest-environment happy-dom
/**
 * 用户风险:列表行操作格按需分包,分包慢时整列操作区空白、分隔线晚到、列宽跳动;到达后版面再挪一次。
 * 钉住:分包到达前占位格已有同一外壳与发丝分隔线,列表立即标记「有操作」;到达后换成成品按钮。
 */
import { act, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { ListProps, ListRowProps } from "./list-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// `cell.fail` 为真时分包 import 失败(部署后旧 chunk 404 / 断网)。
const cell = vi.hoisted(() => ({ gate: Promise.resolve(), fail: false }));

let view: MountedView | null = null;
let release: () => void = () => undefined;

/** 每个用例一份全新的模块:lazyPart 的缓存不跨用例。 */
async function loadList(): Promise<{ List: ComponentType<ListProps>; ListRow: ComponentType<ListRowProps> }> {
  vi.resetModules();
  vi.doMock("./list-row-actions-cell", async () => {
    await cell.gate;
    if (cell.fail) throw new Error("chunk 404");
    return vi.importActual<typeof import("./list-row-actions-cell")>("./list-row-actions-cell");
  });
  const module = await import("./list-row");
  return { List: module.List, ListRow: module.ListRow };
}

async function until(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 150 && !condition(); attempt++) await settle(20);
}

beforeEach(() => {
  cell.fail = false;
  cell.gate = new Promise<void>((resolve) => {
    release = resolve;
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.doUnmock("./list-row-actions-cell");
});

describe("ListRow actions — 分包占位", () => {
  it("分包到达前就是可点的真按钮(同一外壳与分隔线),列表立即标记有操作;「⋯」点过,成品到达后菜单直接展开", async () => {
    const { List, ListRow } = await loadList();
    const onConfirm = vi.fn();
    view = await mount(
      <List testId="ph-list">
        <ListRow
          testId="ph"
          title="占位"
          href="/ph"
          actions={[
            { key: "a", label: "确认出库", onSelect: onConfirm, testId: "ph-a" },
            { key: "b", label: "已出库", disabled: true, testId: "ph-b" },
            { key: "c", label: "关联出库单", testId: "ph-c" },
          ]}
        />
      </List>,
    );
    const bar = view.host.querySelector<HTMLElement>("[data-test-id='ph-actions']")!;
    expect(bar.getAttribute("data-pending")).toBe("true");
    expect(bar.className).toContain("border-l");
    expect(bar.className).toContain("pl-3");
    expect(view.host.querySelector("[data-test-id='ph-list']")!.getAttribute("data-has-actions")).toBe("true");
    // 加载期间点击照常生效;禁用照常
    await act(async () => view!.host.querySelector<HTMLButtonElement>("[data-test-id='ph-a']")!.click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector<HTMLButtonElement>("[data-test-id='ph-b']")!.disabled).toBe(true);
    // 「⋯」活占位:点了记下
    await act(async () => view!.host.querySelector<HTMLButtonElement>("[data-test-id='ph-actions-more']")!.click());

    release();
    await until(() => view!.host.querySelector("[data-test-id='ph-actions']")?.getAttribute("data-pending") === null);
    await until(() => document.body.querySelector("[role='menu']") !== null);
    expect(document.body.querySelector("[role='menu'] [data-test-id='ph-c']")).not.toBeNull();
  }, 15_000);

  it("分包加载失败:占位格里出现「重试」(不悄悄丢掉操作),点了重新加载,成功后换成成品按钮", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    cell.fail = true;
    release();
    const { List, ListRow } = await loadList();
    view = await mount(
      <List testId="fail-list">
        <ListRow testId="fr" title="失败" actions={[{ key: "a", label: "确认出库", testId: "fr-a" }]} />
      </List>,
    );
    const retry = () => view!.host.querySelector<HTMLButtonElement>("[data-test-id='fr-actions-retry']");
    await until(() => retry() !== null);
    expect(retry()!.type).toBe("button");
    expect(retry()!.textContent).toBe("重试");
    expect(retry()!.getAttribute("aria-label")).toBe("操作加载失败，点击重试");
    expect(retry()!.closest("[data-part='list-row-actions']")?.className).toContain("border-l");
    // 失败态里动作按钮照常可用
    expect(view.host.querySelector("[data-test-id='fr-a']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='fail-list']")!.getAttribute("data-has-actions")).toBe("true");

    cell.fail = false;
    await act(async () => retry()!.click());
    await until(() => view!.host.querySelector("[data-test-id='fr-actions']")?.getAttribute("data-pending") === null);
    expect(view.host.querySelector("[data-test-id='fr-actions']")?.getAttribute("data-pending")).toBeNull();
    expect(retry()).toBeNull();
    expect(view.host.querySelector("[data-test-id='fr-a']")).not.toBeNull();
  });
});
