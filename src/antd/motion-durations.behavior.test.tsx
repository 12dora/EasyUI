// @vitest-environment happy-dom
/**
 * 用户风险:切到「减弱」动效档后,轮播与回到顶部仍按固定毫秒播放(与其余动效节奏不一致);
 * 「无动效」档下它们本该立即完成。
 */
import { forwardRef, useImperativeHandle, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ speed: [] as number[], duration: [] as number[] }));

vi.mock("antd", async (importOriginal) => {
  const real = await importOriginal<typeof import("antd")>();
  const CarouselStub = forwardRef<unknown, { speed?: number; children?: ReactNode }>(function CarouselStub({ speed, children }, ref) {
    seen.speed.push(speed ?? -1);
    useImperativeHandle(ref, () => ({ prev: () => undefined, next: () => undefined }));
    return <div>{children}</div>;
  });
  const BackTopStub = ({ duration }: { duration?: number }) => {
    seen.duration.push(duration ?? -1);
    return null;
  };
  return { ...real, Carousel: CarouselStub, FloatButton: Object.assign(() => null, { BackTop: BackTopStub }) };
});

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { MOTION_SUBTLE_FACTOR, MotionPolicy } from "../motion-policy";
import { Carousel } from "./carousel";
import { BackToTop } from "./float-action";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const slides = [{ key: "a", content: "A" }, { key: "b", content: "B" }];

beforeEach(() => {
  installReducedMotion(false);
  seen.speed.length = 0;
  seen.duration.length = 0;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const last = (values: number[]) => values[values.length - 1];

describe("Carousel speed 跟随 MotionPolicy", () => {
  it("默认取 enter 时长,subtle 缩短,none 为 0", async () => {
    view = await mount(<MotionPolicy level="default"><Carousel slides={slides} /></MotionPolicy>);
    expect(last(seen.speed)).toBe(Math.round(DURATION.page * 1000));
    await view.unmount();
    view = await mount(<MotionPolicy level="subtle"><Carousel slides={slides} /></MotionPolicy>);
    expect(last(seen.speed)).toBe(Math.round(DURATION.page * MOTION_SUBTLE_FACTOR * 1000));
    await view.unmount();
    view = await mount(<MotionPolicy level="none"><Carousel slides={slides} /></MotionPolicy>);
    expect(last(seen.speed)).toBe(0);
  });

  it("系统减少动态下为 0", async () => {
    installReducedMotion(true);
    view = await mount(<Carousel slides={slides} />);
    expect(last(seen.speed)).toBe(0);
  });
});

describe("BackToTop duration 跟随 MotionPolicy", () => {
  it("默认取 navigation 时长,subtle 缩短,none 为 1ms(antd 不接受 0)", async () => {
    view = await mount(<MotionPolicy level="default"><BackToTop /></MotionPolicy>);
    expect(last(seen.duration)).toBe(Math.round(DURATION.base * 1000));
    await view.unmount();
    view = await mount(<MotionPolicy level="subtle"><BackToTop /></MotionPolicy>);
    expect(last(seen.duration)).toBe(Math.round(DURATION.base * MOTION_SUBTLE_FACTOR * 1000));
    await view.unmount();
    view = await mount(<MotionPolicy level="none"><BackToTop /></MotionPolicy>);
    expect(last(seen.duration)).toBe(1);
  });
});
