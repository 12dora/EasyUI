// @vitest-environment happy-dom
/**
 * 用户风险:溢出菜单分包慢 / 加载失败时,「⋯」入口是死控件:点了没反应、焦点被换节点丢掉、失败后无法重试。
 * 入口要把加载期间的点击记下并在菜单到达后展开,持有焦点时交给真实触发器,失败后点击即重试。
 */
import { act, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { CardHeaderActionsProps } from "./card-header-actions";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 菜单分包:`menu.gate` 未放行前 import 一直挂起(慢网);`menu.fail` 为真时 import 失败(chunk 404)。
const menu = vi.hoisted(() => ({ gate: Promise.resolve(), fail: false }));

const ITEMS = [
  { key: "a", label: "调整额度" },
  { key: "b", label: "申请临时额度" },
  { key: "c", label: "登记协议", testId: "item-c" },
];

/** 每个用例一份全新的模块:lazyPart 的失败 / 重试计数不跨用例。 */
async function loadActions(): Promise<ComponentType<CardHeaderActionsProps>> {
  vi.resetModules();
  // doMock 每次重新登记:模拟模块的结果不跨用例缓存
  vi.doMock("./card-header-actions-menu", async () => {
    await menu.gate;
    if (menu.fail) throw new Error("chunk 404");
    return vi.importActual<typeof import("./card-header-actions-menu")>("./card-header-actions-menu");
  });
  const module = await import("./card-header-actions");
  return module.CardHeaderActions;
}

let view: MountedView | null = null;
let release: () => void = () => undefined;

beforeEach(() => {
  menu.fail = false;
  menu.gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.doUnmock("./card-header-actions-menu");
  document.body.querySelectorAll("[role='menu']").forEach((node) => node.remove());
});

/** 等条件成立(分包经 resetModules 重新转换,耗时不定)。 */
async function until(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 150 && !condition(); attempt++) await settle(20);
}

const placeholder = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-part='header-actions-more-placeholder']");
const failed = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("[data-part='header-actions-more-failed']");

describe("CardHeaderActions 溢出入口 · 加载中", () => {
  it("加载期间点击:菜单到达后自动展开", async () => {
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    const trigger = placeholder(view.host)!;
    expect(trigger).not.toBeNull();
    await act(async () => trigger.click());
    expect(document.querySelector("[role='menu']")).toBeNull();
    release();
    await until(() => document.querySelector("[role='menu']") !== null);
    expect(document.querySelector("[role='menu']")).not.toBeNull();
    expect(document.querySelector("[data-test-id='item-c']")).not.toBeNull();
  });

  it("加载期间按 ↓:同样记下并在到达后展开", async () => {
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    await act(async () => {
      placeholder(view!.host)!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    });
    release();
    await until(() => document.querySelector("[role='menu']") !== null);
    expect(document.querySelector("[role='menu']")).not.toBeNull();
  });

  it("没点过只持有焦点:到达后不展开,焦点交给真实触发器", async () => {
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    const trigger = placeholder(view.host)!;
    await act(async () => trigger.focus());
    release();
    await until(() => placeholder(view!.host) === null);
    expect(document.querySelector("[role='menu']")).toBeNull();
    const real = view.host.querySelector<HTMLElement>("[aria-haspopup='menu']");
    expect(real).not.toBeNull();
    expect(real).not.toBe(trigger);
    expect(document.activeElement).toBe(real);
  });

  it("没有交互时不展开、也不抢焦点", async () => {
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    release();
    await settle(30);
    expect(document.querySelector("[role='menu']")).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("CardHeaderActions 溢出入口 · 交接清理", () => {
  it("加载期间点过后溢出消失:之后溢出再出现、菜单到达时不展开也不抢焦点", async () => {
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    await act(async () => placeholder(view!.host)!.click());
    await view.rerender(<Actions items={ITEMS.slice(0, 2)} />);
    expect(view.host.querySelector("[aria-haspopup='menu']")).toBeNull();
    await view.rerender(<Actions items={ITEMS} />);
    release();
    await until(() => placeholder(view!.host) === null);
    expect(document.querySelector("[role='menu']")).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("CardHeaderActions 溢出入口 · 加载失败", () => {
  it("失败后入口是可点的重试入口(同盒子、带名称),点击重试成功后展开菜单", async () => {
    menu.fail = true;
    release();
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    await until(() => failed(view!.host) !== null);
    const retry = failed(view.host);
    expect(retry).not.toBeNull();
    expect(placeholder(view.host)).toBeNull();
    expect(retry!.getAttribute("aria-label")).toBe("更多操作");
    expect(retry!.getAttribute("data-icon-only")).toBe("true");
    menu.fail = false;
    await act(async () => retry!.click());
    await until(() => document.querySelector("[role='menu']") !== null);
    expect(failed(view.host)).toBeNull();
    expect(document.querySelector("[role='menu']")).not.toBeNull();
  });

  it("重试仍失败:回到失败入口,焦点留在入口上", async () => {
    menu.fail = true;
    release();
    const Actions = await loadActions();
    view = await mount(<Actions items={ITEMS} />);
    await until(() => failed(view!.host) !== null);
    const retry = failed(view.host)!;
    await act(async () => retry.focus());
    await act(async () => retry.click());
    await settle(30);
    const next = failed(view.host);
    expect(next).not.toBeNull();
    expect(document.activeElement).toBe(next);
  });
});
