// @vitest-environment happy-dom
/**
 * 用户风险:有 key 的分段增删 / 换序时,留下的段拿别的段的位置和宽度当补间起点(颜色从错的地方滑过来);
 * 缩到 0 的段瞬间消失。
 */
import { useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { flipSegments, useSegmentFlip, type FlipSegment, type SegmentFlip } from "./progress-bar-flip";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const frames: SegmentFlip[] = [];

function Probe({ segments, enabled = true }: { segments: readonly FlipSegment[]; enabled?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  frames.push(useSegmentFlip(segments, enabled, track, 60));
  return <div ref={track} />;
}

const layout = (items: Array<[string, number]>) => flipSegments(items.map(([key, width]) => ({ key, tone: "accent", width })));
const tweenFrames = () => frames.filter((frame) => frame.from !== null);

describe("useSegmentFlip", () => {
  it("按 key 取旧几何:换序后每段拿自己的旧位置,不按下标", async () => {
    frames.length = 0;
    view = await mount(<Probe segments={layout([["a", 40], ["b", 10]])} />);
    await view.rerender(<Probe segments={layout([["b", 10], ["a", 40]])} />);
    const from = tweenFrames().at(-1)?.from;
    expect(from?.get("a")).toMatchObject({ start: 0, width: 40 });
    expect(from?.get("b")).toMatchObject({ start: 40, width: 10 });
  });

  it("段被移除:旧段留作退场层,过了时长后清掉", async () => {
    frames.length = 0;
    view = await mount(<Probe segments={layout([["a", 40], ["b", 10]])} />);
    await view.rerender(<Probe segments={layout([["b", 10]])} />);
    const last = () => frames.at(-1);
    expect(last()?.ghosts.map((g) => g.key)).toEqual(["a"]);
    expect(last()?.ghosts[0]?.collapsing).toBe(true);
    await settle(150);
    expect(last()?.ghosts).toEqual([]);
  });

  it("段缩到 0 但仍在:同样留退场层(宽度 0 的段自己画不出来)", async () => {
    frames.length = 0;
    view = await mount(<Probe segments={layout([["a", 40], ["b", 10]])} />);
    await view.rerender(<Probe segments={layout([["a", 0], ["b", 10]])} />);
    expect(frames.at(-1)?.ghosts).toEqual([expect.objectContaining({ key: "a", width: 40 })]);
  });

  it("本来就是 0 宽的段不留退场层;无动效不补间也不留退场层", async () => {
    frames.length = 0;
    view = await mount(<Probe segments={layout([["a", 0], ["b", 10]])} />);
    await view.rerender(<Probe segments={layout([["b", 10]])} />);
    expect(frames.at(-1)?.ghosts).toEqual([]);
    await view.rerender(<Probe segments={layout([["a", 30], ["b", 10]])} enabled={false} />);
    await view.rerender(<Probe segments={layout([["a", 0], ["b", 10]])} enabled={false} />);
    expect(frames.at(-1)?.ghosts).toEqual([]);
    expect(frames.at(-1)?.from).toBeNull();
  });

  it("连续更新:仍在收起的退场层按 key 合并,不重置也不消失;回到可见的交还给真实段", async () => {
    frames.length = 0;
    view = await mount(<Probe segments={layout([["a", 40], ["b", 10]])} />);
    await view.rerender(<Probe segments={layout([["a", 0], ["b", 10]])} />);
    expect(frames.at(-1)?.ghosts).toEqual([expect.objectContaining({ key: "a", width: 40, collapsing: true })]);
    frames.length = 0;
    await view.rerender(<Probe segments={layout([["a", 0], ["b", 30]])} />);
    const tween = tweenFrames();
    expect(tween.length).toBeGreaterThan(0);
    expect(tween.every((frame) => frame.ghosts.some((g) => g.key === "a" && g.collapsing))).toBe(true);
    expect(frames.at(-1)?.ghosts.map((g) => g.key)).toEqual(["a"]);
    await view.rerender(<Probe segments={layout([["a", 20], ["b", 30]])} />);
    expect(frames.at(-1)?.ghosts.some((g) => g.key === "a")).toBe(false);
  });

  it("新旧退场层并存:新的从未开始收起,旧的一直在收起", async () => {
    frames.length = 0;
    view = await mount(<Probe segments={layout([["a", 40], ["b", 10], ["c", 10]])} />);
    await view.rerender(<Probe segments={layout([["a", 0], ["b", 10], ["c", 10]])} />);
    frames.length = 0;
    await view.rerender(<Probe segments={layout([["a", 0], ["b", 0], ["c", 10]])} />);
    const first = tweenFrames()[0];
    expect(first?.ghosts.map((g) => [g.key, g.collapsing])).toEqual([["a", true], ["b", false]]);
    expect(frames.at(-1)?.ghosts.map((g) => [g.key, g.collapsing])).toEqual([["a", true], ["b", true]]);
  });
});
