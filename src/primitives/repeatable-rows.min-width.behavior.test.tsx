// @vitest-environment happy-dom
/**
 * 用户风险:列有各自下限、下限之和超过 `wrapAt` 档时,行在「已不叠、但列放不下」的区间里被裁 / 压住删除钮;
 * 或首帧先画出一整排再跳成单列(闪一下被裁的行)。这里钉住 `minRowWidth`(各列下限之和):字段区窄于「它 + 列间距」就叠成单列
 * (不论 wrapAt 档与排版),不窄于它时行为与不给它完全一样,首帧未量到先叠。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Harness } from "./repeatable-rows.test-harness";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Callback = (entries: { target: Element; contentRect: { width: number; height: number } }[]) => void;

const observers: { callback: Callback; targets: Element[]; disconnected: boolean }[] = [];
const REAL_OBSERVER = globalThis.ResizeObserver;
const REAL_CLIENT_WIDTH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
/** 字段区(`data-part="repeatable-rows-fields"`)此刻的内容宽;其余元素量到 0。 */
let fieldsWidth = 0;
/** 字段区的列间距(真实浏览器里由 `gap-x-3` 算出;happy-dom 不解析类,这里按计算样式桩出)。 */
const GAP = 12;

class FakeResizeObserver {
  private readonly record: (typeof observers)[number];
  constructor(callback: Callback) {
    this.record = { callback, targets: [], disconnected: false };
    observers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.push(target);
  }
  disconnect() {
    this.record.disconnected = true;
  }
  unobserve() {}
}

/** 字段区变宽 / 变窄:改量到的宽度,并让 ResizeObserver 回报。 */
function resizeFields(width: number) {
  fieldsWidth = width;
  act(() => {
    for (const record of observers.filter((o) => !o.disconnected)) record.callback(record.targets.map((target) => ({ target, contentRect: { width, height: 40 } })));
  });
}

let view: MountedView | null = null;
beforeEach(() => {
  installReducedMotion(false);
  observers.length = 0;
  fieldsWidth = 0;
  const realComputedStyle = globalThis.getComputedStyle.bind(globalThis);
  vi.spyOn(globalThis, "getComputedStyle").mockImplementation((element: Element, pseudo?: string | null) => {
    const style = realComputedStyle(element, pseudo);
    if (element.getAttribute("data-part") !== "repeatable-rows-fields") return style;
    return new Proxy(style, { get: (target, key) => (key === "columnGap" ? `${GAP}px` : Reflect.get(target, key)) });
  });
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "repeatable-rows-fields" ? fieldsWidth : 0;
    },
  });
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = REAL_OBSERVER;
  if (REAL_CLIENT_WIDTH) Object.defineProperty(HTMLElement.prototype, "clientWidth", REAL_CLIENT_WIDTH);
  else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  installReducedMotion(false);
});

const twoFields = (row: { testId?: string }) => (
  <>
    <input aria-label="值" data-test-id={`${row.testId}-value`} />
    <input aria-label="显示名" data-test-id={`${row.testId}-label`} />
  </>
);

const fieldsOf = (host: HTMLElement, key = "a") => byTestId(host, `clauses-row-${key}`).querySelector<HTMLElement>("[data-part='repeatable-rows-fields']")!;
const classesOf = (host: HTMLElement, key = "a") => fieldsOf(host, key).className.split(/\s+/);
const stackedOf = (host: HTMLElement, key = "a") => fieldsOf(host, key).dataset.minStacked === "true";

/** 一排时的宽档类(带 columns);叠成单列时一个都不该有。 */
const WIDE_WITH_COLUMNS = "ws-lg:grid-cols-[var(--easy-repeatable-cols)]";

describe("RepeatableRows minRowWidth", () => {
  it("不给 minRowWidth:行为与以前完全一样(不观察尺寸、无叠放标记、宽档类原样)", async () => {
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" renderRow={twoFields} />);
    expect(observers).toHaveLength(0);
    expect(stackedOf(view.host)).toBe(false);
    expect(classesOf(view.host)).toEqual(expect.arrayContaining(["grid-cols-1", WIDE_WITH_COLUMNS]));
  });

  it("字段区窄于「minRowWidth + 列间距」:叠成单列(去掉宽档类),不窄于时按 wrapAt 档排一行;恰好等于不叠", async () => {
    fieldsWidth = 700;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={600} renderRow={twoFields} />);
    expect(stackedOf(view.host)).toBe(false);
    expect(classesOf(view.host)).toContain(WIDE_WITH_COLUMNS);

    resizeFields(600 + GAP - 1);
    expect(stackedOf(view.host)).toBe(true);
    expect(classesOf(view.host)).toContain("grid-cols-1");
    expect(classesOf(view.host)).not.toContain(WIDE_WITH_COLUMNS);

    resizeFields(600 + GAP);
    expect(stackedOf(view.host)).toBe(false);
    expect(classesOf(view.host)).toContain(WIDE_WITH_COLUMNS);
  });

  it("列间距按列数算:三列补两个间距,两列补一个", async () => {
    const threeFields = (row: { testId?: string }) => (
      <>
        <input aria-label="甲" data-test-id={`${row.testId}-a`} />
        <input aria-label="乙" data-test-id={`${row.testId}-b`} />
        <input aria-label="丙" data-test-id={`${row.testId}-c`} />
      </>
    );
    fieldsWidth = 600 + GAP;
    view = await mount(<Harness columns="1fr 1fr 1fr" minRowWidth={600} renderRow={threeFields} />);
    expect(stackedOf(view.host)).toBe(true);
    resizeFields(600 + 2 * GAP);
    expect(stackedOf(view.host)).toBe(false);
  });

  it("首帧未量到(宽度 0:SSR / 未布局)先叠成单列,不先画一整排", async () => {
    fieldsWidth = 0;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={600} renderRow={twoFields} />);
    expect(stackedOf(view.host)).toBe(true);
    expect(classesOf(view.host)).not.toContain(WIDE_WITH_COLUMNS);
    resizeFields(640);
    expect(stackedOf(view.host)).toBe(false);
  });

  it("挂载时已经够宽:首次提交就是一排(layout 阶段同步量到,不先叠后跳)", async () => {
    fieldsWidth = 900;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={600} renderRow={twoFields} />);
    expect(stackedOf(view.host)).toBe(false);
  });

  it("minRowWidth 变了按新值重判(不重新挂载行)", async () => {
    fieldsWidth = 700;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={600} renderRow={twoFields} />);
    const row = fieldsOf(view.host);
    expect(stackedOf(view.host)).toBe(false);
    await view.rerender(<Harness columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={800} renderRow={twoFields} />);
    expect(fieldsOf(view.host)).toBe(row);
    expect(stackedOf(view.host)).toBe(true);
    await view.rerender(<Harness columns="minmax(0,2fr) minmax(0,3fr)" renderRow={twoFields} />);
    expect(stackedOf(view.host)).toBe(false);
    expect(classesOf(view.host)).toContain(WIDE_WITH_COLUMNS);
  });

  it("不给 columns(字段等分):叠成单列时没有 grid-flow-col / auto-cols-fr", async () => {
    fieldsWidth = 300;
    view = await mount(<Harness minRowWidth={600} renderRow={twoFields} />);
    const classes = classesOf(view.host);
    expect(classes).toContain("grid-cols-1");
    expect(classes.some((name) => name.includes("grid-flow-col") || name.includes("auto-cols-fr"))).toBe(false);
    resizeFields(640);
    expect(classesOf(view.host)).toEqual(expect.arrayContaining(["ws-lg:grid-flow-col", "ws-lg:auto-cols-fr"]));
  });

  it("wrapAt=never 也生效:窄于 minRowWidth 才叠,宽了回到一排", async () => {
    fieldsWidth = 400;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" wrapAt="never" minRowWidth={600} renderRow={twoFields} />);
    expect(stackedOf(view.host)).toBe(true);
    expect(classesOf(view.host)).not.toContain("grid-cols-[var(--easy-repeatable-cols)]");
    resizeFields(650);
    expect(classesOf(view.host)).toContain("grid-cols-[var(--easy-repeatable-cols)]");
  });

  it("layout=cards:同样按字段区(卡片内容宽)判定", async () => {
    fieldsWidth = 400;
    view = await mount(<Harness layout="cards" columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={600} renderRow={twoFields} />);
    expect(byTestId(view.host, "clauses-row-a").querySelector("[data-part='repeatable-rows-card']")).toBeTruthy();
    expect(stackedOf(view.host)).toBe(true);
    expect(classesOf(view.host)).not.toContain(WIDE_WITH_COLUMNS);
    resizeFields(620);
    expect(stackedOf(view.host)).toBe(false);
    expect(classesOf(view.host)).toContain(WIDE_WITH_COLUMNS);
  });

  it("每一行各自量:所有行同时叠 / 同时展开", async () => {
    fieldsWidth = 300;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" minRowWidth={600} renderRow={twoFields} />);
    expect([stackedOf(view.host, "a"), stackedOf(view.host, "b")]).toEqual([true, true]);
    resizeFields(800);
    expect([stackedOf(view.host, "a"), stackedOf(view.host, "b")]).toEqual([false, false]);
  });

  it("叠成单列时 labelMode=narrow / first 的标签直接可见,一排时只给读屏(first 的首行除外)", async () => {
    const labelsOf = (key: string) => Array.from(byTestId(view!.host, `clauses-row-${key}`).querySelectorAll<HTMLElement>("[data-part='repeatable-rows-column-label']"));
    fieldsWidth = 300;
    view = await mount(<Harness columns="minmax(0,2fr) minmax(0,3fr)" columnLabels={["值", "显示名"]} labelMode="first" minRowWidth={600} renderRow={twoFields} />);
    expect(labelsOf("b").every((label) => !label.className.includes("sr-only"))).toBe(true);
    resizeFields(800);
    expect(labelsOf("a").every((label) => !label.className.includes("sr-only"))).toBe(true);
    expect(labelsOf("b").every((label) => label.className.split(" ").includes("ws-lg:sr-only"))).toBe(true);
  });
});
