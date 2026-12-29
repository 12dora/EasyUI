/**
 * 滚动跟随的触发器:滚动与窗口尺寸一变就按帧重判一次。
 *
 * 分区 / 滚动区 / 吸顶页眉自己的尺寸变化不在这里观察 —— 由 `use-scroll-spy.ts` 经 `useElementSize`
 * 跟踪后调 `schedule`(全库只有它一处 ResizeObserver)。
 */

export interface FrameThrottle {
  schedule: () => void;
  cancel: () => void;
}

/** 按帧节流:一帧最多跑一次;没有 `requestAnimationFrame` 的环境退回 16ms 定时器。 */
export function throttleFrame(run: () => void): FrameThrottle {
  const raf = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function";
  let handle = 0;
  const cancel = () => {
    if (handle === 0) return;
    if (raf) window.cancelAnimationFrame(handle);
    else window.clearTimeout(handle);
    handle = 0;
  };
  const schedule = () => {
    if (handle !== 0) return;
    const done = () => {
      handle = 0;
      run();
    };
    handle = raf ? window.requestAnimationFrame(done) : window.setTimeout(done, 16);
  };
  return { schedule, cancel };
}

/** 滚动区(`null` = 视口)的 `scroll` 与窗口 `resize` 挂到同一个节流上,返回摘除函数。 */
export function watchScroll(root: Element | null, frame: FrameThrottle): () => void {
  const target: EventTarget = root ?? window;
  target.addEventListener("scroll", frame.schedule, { passive: true });
  window.addEventListener("resize", frame.schedule);
  return () => {
    frame.cancel();
    target.removeEventListener("scroll", frame.schedule);
    window.removeEventListener("resize", frame.schedule);
  };
}
