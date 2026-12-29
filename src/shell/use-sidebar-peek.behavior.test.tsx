// @vitest-environment happy-dom
/**
 * 用户风险:收起侧栏后,指针扫过 64px 轨道就弹出浮层会很吵;从轨道挪到浮层途中浮层闪退又让人够不着导航;
 * 按 Esc、切回展开态、组件卸载后浮层或计时器残留,会出现"自己弹出来"的幽灵浮层。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import {
  SIDEBAR_PEEK_CLOSE_DELAY_MS,
  SIDEBAR_PEEK_OPEN_DELAY_MS,
  useSidebarPeek,
  type SidebarPeek,
} from "./use-sidebar-peek";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let latest: SidebarPeek | null = null;

function Probe({ enabled }: { enabled: boolean }) {
  latest = useSidebarPeek(enabled);
  return <div data-test-id="peek" data-open={String(latest.open)} />;
}

function peek(): SidebarPeek {
  if (latest === null) throw new Error("Probe not mounted");
  return latest;
}

async function run(fn: () => void): Promise<void> {
  await act(async () => fn());
}

async function tick(ms: number): Promise<void> {
  await act(async () => vi.advanceTimersByTime(ms));
}

async function openPeek(): Promise<void> {
  await run(() => peek().railHandlers.onPointerEnter());
  await tick(SIDEBAR_PEEK_OPEN_DELAY_MS);
  expect(peek().open).toBe(true);
}

let view: MountedView | null = null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  latest = null;
  vi.useRealTimers();
});

describe("useSidebarPeek", () => {
  it("指针在轨道上停够 120ms 才弹出", async () => {
    view = await mount(<Probe enabled />);
    await run(() => peek().railHandlers.onPointerEnter());
    await tick(SIDEBAR_PEEK_OPEN_DELAY_MS - 1);
    expect(peek().open).toBe(false);
    await tick(1);
    expect(peek().open).toBe(true);
  });

  it("没停够就离开轨道:取消弹出", async () => {
    view = await mount(<Probe enabled />);
    await run(() => peek().railHandlers.onPointerEnter());
    await tick(SIDEBAR_PEEK_OPEN_DELAY_MS - 20);
    await run(() => peek().railHandlers.onPointerLeave());
    await tick(SIDEBAR_PEEK_OPEN_DELAY_MS * 2);
    expect(peek().open).toBe(false);
  });

  it("打开后离开轨道:250ms 后收回", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await run(() => peek().railHandlers.onPointerLeave());
    await tick(SIDEBAR_PEEK_CLOSE_DELAY_MS - 1);
    expect(peek().open).toBe(true);
    await tick(1);
    expect(peek().open).toBe(false);
  });

  it("从轨道挪进浮层:收回计时被取消,浮层保持", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await run(() => peek().railHandlers.onPointerLeave());
    await tick(100);
    await run(() => peek().panelHandlers.onPointerEnter());
    await tick(SIDEBAR_PEEK_CLOSE_DELAY_MS * 2);
    expect(peek().open).toBe(true);
  });

  it("离开浮层后 250ms 收回;途中回到轨道则保持", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await run(() => peek().panelHandlers.onPointerEnter());
    await run(() => peek().panelHandlers.onPointerLeave());
    await tick(100);
    await run(() => peek().railHandlers.onPointerEnter());
    await tick(SIDEBAR_PEEK_CLOSE_DELAY_MS * 2);
    expect(peek().open).toBe(true);

    await run(() => peek().panelHandlers.onPointerLeave());
    await tick(SIDEBAR_PEEK_CLOSE_DELAY_MS);
    expect(peek().open).toBe(false);
  });

  it("Esc 立即收回", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await run(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(peek().open).toBe(false);
  });

  it("其他按键不收回", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await run(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    });
    expect(peek().open).toBe(true);
  });

  it("close() 立即收回并取消待弹出的计时", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await run(() => peek().close());
    expect(peek().open).toBe(false);

    await run(() => peek().railHandlers.onPointerEnter());
    await run(() => peek().close());
    await tick(SIDEBAR_PEEK_OPEN_DELAY_MS * 2);
    expect(peek().open).toBe(false);
  });

  it("停用时收回,且待弹出的计时不再生效", async () => {
    view = await mount(<Probe enabled />);
    await openPeek();
    await view.rerender(<Probe enabled={false} />);
    expect(peek().open).toBe(false);

    await view.rerender(<Probe enabled />);
    await run(() => peek().railHandlers.onPointerEnter());
    await view.rerender(<Probe enabled={false} />);
    await tick(SIDEBAR_PEEK_OPEN_DELAY_MS * 2);
    expect(peek().open).toBe(false);
  });

  it("停用状态下指针进入轨道不弹出", async () => {
    view = await mount(<Probe enabled={false} />);
    await run(() => peek().railHandlers.onPointerEnter());
    await tick(SIDEBAR_PEEK_OPEN_DELAY_MS * 2);
    expect(peek().open).toBe(false);
  });

  it("卸载时清掉所有计时器", async () => {
    view = await mount(<Probe enabled />);
    await run(() => peek().railHandlers.onPointerEnter());
    expect(vi.getTimerCount()).toBe(1);
    await view.unmount();
    view = null;
    expect(vi.getTimerCount()).toBe(0);
  });
});
