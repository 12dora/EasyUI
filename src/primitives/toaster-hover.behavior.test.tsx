// @vitest-environment happy-dom
/**
 * User risk: a timed toast vanishes while the pointer rests on it (can't read / click the action),
 * or every toast adds its own document listener that measures layout on each mouse move.
 */
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { toast } from "../toast";
import { Toaster } from "./toaster";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeAll(() => installReducedMotion());
afterEach(async () => {
  vi.restoreAllMocks();
  toast.clear();
  await view?.unmount();
  view = null;
});

const cards = () => Array.from(document.body.querySelectorAll<HTMLElement>("[data-test-toast]"));

function placeCard(card: HTMLElement, rect: { left: number; top: number; right: number; bottom: number }): void {
  card.getBoundingClientRect = () => ({ ...rect, x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top, toJSON: () => ({}) });
}

async function movePointer(x: number, y: number): Promise<void> {
  await act(async () => {
    document.dispatchEvent(new MouseEvent("pointermove", { clientX: x, clientY: y }));
    await new Promise((resolve) => window.setTimeout(resolve, 40));
  });
}

describe("Toaster hover: one shared listener", () => {
  it("attaches a single passive pointermove listener for the whole stack", async () => {
    const add = vi.spyOn(document, "addEventListener");
    view = await mount(<Toaster />);
    toast.info("a", { duration: 5000 });
    toast.info("b", { duration: 5000 });
    toast.info("c", { duration: 5000 });
    await settle();
    const moves = add.mock.calls.filter(([type]) => type === "pointermove");
    expect(moves).toHaveLength(1);
    expect(moves[0]?.[2]).toMatchObject({ passive: true });
  });

  it("attaches nothing while only persistent toasts are shown, and removes the listener when the stack empties", async () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    view = await mount(<Toaster />);
    toast.info("sticky", { duration: 0 });
    await settle();
    expect(add.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(0);
    toast.clear();
    toast.info("timed", { duration: 5000 });
    await settle();
    expect(add.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(1);
    toast.clear();
    await settle();
    expect(remove.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(1);
  });
});

describe("Toaster hover: pause semantics", () => {
  it("keeps a toast while the pointer is over it and dismisses it after the pointer leaves", async () => {
    view = await mount(<Toaster />);
    toast.info("hover me", { duration: 300 });
    await settle();
    const [card] = cards();
    if (!card) throw new Error("toast missing");
    placeCard(card, { left: 100, top: 100, right: 300, bottom: 160 });
    await movePointer(150, 130);
    await settle(450);
    expect(cards()).toHaveLength(1);
    await movePointer(10, 10);
    await settle(450);
    expect(cards()).toHaveLength(0);
  });

  it("pauses only the card under the pointer", async () => {
    view = await mount(<Toaster />);
    toast.info("first", { id: "first", duration: 300 });
    toast.info("second", { id: "second", duration: 300 });
    await settle();
    const [first, second] = cards();
    if (!first || !second) throw new Error("toasts missing");
    placeCard(first, { left: 100, top: 100, right: 300, bottom: 160 });
    placeCard(second, { left: 100, top: 200, right: 300, bottom: 260 });
    await movePointer(150, 230);
    await settle(450);
    expect(cards().map((card) => card.dataset.toastId)).toEqual(["second"]);
  });

  it("does not hand a dismissed card's hover to a re-pushed toast with the same id", async () => {
    view = await mount(<Toaster />);
    toast.info("keep", { id: "keep", duration: 5000 });
    toast.info("again", { id: "again", duration: 300 });
    await settle();
    const card = cards().find((item) => item.dataset.toastId === "again");
    if (!card) throw new Error("toast missing");
    placeCard(card, { left: 100, top: 100, right: 300, bottom: 160 });
    await movePointer(150, 130);
    await act(async () => toast.dismiss("again"));
    await settle(50);
    toast.info("again", { id: "again", duration: 300 });
    await settle(450);
    expect(cards().map((item) => item.dataset.toastId)).toEqual(["keep"]);
  });
});
