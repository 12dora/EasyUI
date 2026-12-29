// @vitest-environment happy-dom
/**
 * 用户风险:切走标签页(阅读器卸载)后,排队中的二次滚动仍然执行,页面莫名跳动。
 */
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReaderHits } from "./document-reader-model";
import { useReaderHitNavigation, type ReaderHitNavigation } from "./use-reader-hits";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const HITS = { total: 2 } as unknown as ReaderHits;

let host: HTMLElement;
let root: Root;
let navigation: ReaderHitNavigation | null = null;
let frames: Map<number, FrameRequestCallback>;
let scrolls: number;

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  navigation = useReaderHitNavigation(HITS, ref);
  return (
    <div ref={ref}>
      <p data-part="reader-paragraph">
        <mark data-hit-index="0" />
        <mark data-hit-index="1" />
      </p>
    </div>
  );
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  frames = new Map();
  scrolls = 0;
  let nextId = 1;
  Element.prototype.scrollIntoView = () => {
    scrolls += 1;
  };
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(nextId, callback);
    return nextId++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  host.remove();
  vi.unstubAllGlobals();
});

describe("useReaderHitNavigation", () => {
  it("cancels the queued precise scroll when the reader unmounts", () => {
    act(() => root.render(<Probe />));
    act(() => navigation!.step(1));
    expect(scrolls).toBe(1);
    expect(frames.size).toBe(1);
    act(() => root.unmount());
    expect(frames.size).toBe(0);
    for (const callback of frames.values()) callback(0);
    expect(scrolls).toBe(1);
  });

  it("drops the previous queued scroll when stepping again", () => {
    act(() => root.render(<Probe />));
    act(() => navigation!.step(1));
    act(() => navigation!.step(-1));
    expect(frames.size).toBe(1);
  });
});
