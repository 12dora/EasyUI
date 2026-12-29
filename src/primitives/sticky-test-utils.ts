/**
 * 吸顶测试共用的 IntersectionObserver 替身(PageHeader 与 useStickyStuck 的行为测试共用;不发布,见 package.json#files)。
 */

/** 可手动触发的 IntersectionObserver 替身(按 intersectionRatio 回调)。 */
export class FakeObserver {
  static instances: FakeObserver[] = [];
  disconnected = false;
  targets: Element[] = [];
  constructor(
    private readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  disconnect() {
    this.disconnected = true;
  }
  unobserve() {}
  takeRecords() {
    return [];
  }
  /** `rects` 不传时 rootBounds 为 null(跨源 iframe 等),判定退回比例。 */
  fire(intersectionRatio: number, rects?: { top: number; rootTop: number }) {
    const entries = this.targets.map(
      (target) =>
        ({
          target,
          intersectionRatio,
          isIntersecting: intersectionRatio > 0,
          boundingClientRect: { top: rects?.top ?? 0 },
          rootBounds: rects ? { top: rects.rootTop } : null,
        }) as unknown as IntersectionObserverEntry,
    );
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");

export function installObserver(value: unknown) {
  Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, writable: true, value });
}

export function restoreObserver() {
  if (originalObserver) Object.defineProperty(globalThis, "IntersectionObserver", originalObserver);
  else delete (globalThis as Record<string, unknown>).IntersectionObserver;
}
