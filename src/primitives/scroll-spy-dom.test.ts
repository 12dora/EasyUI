// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  atScrollEnd,
  bandLineOf,
  findSpyHeader,
  LAND_EPSILON_PX,
  paddingTopOf,
  readSections,
  relandSection,
  SECTION_OFFSET_PX,
  stickyHeaderBottom,
  tailSpace,
} from "./scroll-spy-dom";

/**
 * 滚动跟随的 DOM 测量。
 *
 * 吸顶页眉的下沿差之毫厘,粘性目录与页眉之间就会空出一条缝、落点的标题行会钻到页眉底下,所以按数字钉住:
 * 吸住时量矩形、没吸住时按「高度 + top + 上内边距」推算,两者是同一条线;sticky 口径 = 前者 − 上内边距。
 * happy-dom 不排版,矩形由用例给。
 */

const PADDING_TOP_PX = 48;
const HEADER_HEIGHT = 148;
const ROOT_TOP = 60;
const LINE = HEADER_HEIGHT + SECTION_OFFSET_PX;

let root: HTMLElement;
let header: HTMLElement;
let rects: Map<Element, { top: number; bottom: number }>;
const originalRect = Element.prototype.getBoundingClientRect;

function setRect(node: Element, top: number, bottom: number): void {
  rects.set(node, { top, bottom });
}

beforeEach(() => {
  rects = new Map();
  Element.prototype.getBoundingClientRect = function rect(this: Element) {
    const box = rects.get(this) ?? { top: 0, bottom: 0 };
    return { ...box, height: box.bottom - box.top, left: 0, right: 900, width: 900, x: 0, y: box.top, toJSON: () => box } as DOMRect;
  };
  root = document.createElement("main");
  root.style.paddingTop = `${PADDING_TOP_PX}px`;
  document.body.append(root);
  setRect(root, ROOT_TOP, ROOT_TOP + 600);
  header = document.createElement("header");
  header.style.position = "sticky";
  root.append(header);
});

afterEach(() => {
  Element.prototype.getBoundingClientRect = originalRect;
  root.remove();
});

describe("`PageHeader sticky`(`-top-px`)的下沿", () => {
  beforeEach(() => {
    header.style.top = "-1px";
  });

  it("吸住时量到的下沿含着那圈上内边距", () => {
    setRect(header, ROOT_TOP + PADDING_TOP_PX - 1, ROOT_TOP + PADDING_TOP_PX - 1 + HEADER_HEIGHT);
    expect(stickyHeaderBottom(root, header)).toBe(PADDING_TOP_PX - 1 + HEADER_HEIGHT);
  });

  it("推算与实量给出同一个数;sticky 口径正好是页眉高度加上 sticky top", () => {
    setRect(header, ROOT_TOP + PADDING_TOP_PX - 1, ROOT_TOP + PADDING_TOP_PX - 1 + HEADER_HEIGHT);
    const measured = stickyHeaderBottom(root, header);
    setRect(header, ROOT_TOP + PADDING_TOP_PX + 200, ROOT_TOP + PADDING_TOP_PX + 200 + HEADER_HEIGHT);
    expect(stickyHeaderBottom(root, header)).toBe(measured);
    expect(measured - paddingTopOf(root)).toBe(HEADER_HEIGHT - 1);
  });
});

describe("负 `top` 抵掉上内边距的页眉", () => {
  beforeEach(() => {
    header.style.top = `-${PADDING_TOP_PX}px`;
  });

  it("吸住时直接量矩形;换行变高时量到的就是变高之后的下沿", () => {
    setRect(header, ROOT_TOP, ROOT_TOP + HEADER_HEIGHT);
    expect(stickyHeaderBottom(root, header)).toBe(HEADER_HEIGHT);
    setRect(header, ROOT_TOP, ROOT_TOP + HEADER_HEIGHT + 40);
    expect(stickyHeaderBottom(root, header)).toBe(HEADER_HEIGHT + 40);
  });

  it("还没吸住时按「高度 + top + 上内边距」推算,与吸住后是同一条线", () => {
    setRect(header, ROOT_TOP + PADDING_TOP_PX, ROOT_TOP + PADDING_TOP_PX + HEADER_HEIGHT);
    expect(stickyHeaderBottom(root, header)).toBe(HEADER_HEIGHT);
  });

  it("分界线留 1px 容差", () => {
    setRect(header, ROOT_TOP + LAND_EPSILON_PX, ROOT_TOP + LAND_EPSILON_PX + HEADER_HEIGHT);
    expect(stickyHeaderBottom(root, header)).toBe(HEADER_HEIGHT + LAND_EPSILON_PX);
  });

  it("不吸顶 / 量不到 / 没有页眉时都是 0", () => {
    setRect(header, ROOT_TOP, ROOT_TOP + HEADER_HEIGHT);
    header.style.position = "static";
    expect(stickyHeaderBottom(root, header)).toBe(0);
    header.style.position = "sticky";
    setRect(header, ROOT_TOP, ROOT_TOP);
    expect(stickyHeaderBottom(root, header)).toBe(0);
    expect(stickyHeaderBottom(root, null)).toBe(0);
  });

  it("文档自身滚动(没有滚动区)时按视口原点算", () => {
    setRect(header, 0, HEADER_HEIGHT);
    expect(stickyHeaderBottom(null, header)).toBe(HEADER_HEIGHT - PADDING_TOP_PX);
  });
});

describe("找吸顶页眉", () => {
  it("有滚动区时只在它里面找:别的滚动区(抽屉背后的页面)里的吸顶页眉盖不住这条带子", () => {
    header.dataset.testId = "head";
    expect(findSpyHeader(root, '[data-test-id="head"]')).toBe(header);
    const outside = document.createElement("div");
    outside.dataset.testId = "outside";
    document.body.append(outside);
    expect(findSpyHeader(root, '[data-test-id="outside"]')).toBeNull();
    // 文档自身滚动(没有滚动区):在整个文档里找。
    expect(findSpyHeader(null, '[data-test-id="outside"]')).toBe(outside);
    expect(findSpyHeader(root, null)).toBeNull();
    outside.remove();
  });
});

describe("可视带比例判定线", () => {
  it("落在页眉下沿到滚动区底边这段可视带自上而下 ratio 处", () => {
    expect(bandLineOf(root, 196, 0.25)).toBe(196 + 101);
    expect(bandLineOf(root, 196, 0.5)).toBe(196 + 202);
  });

  it("不高过落点线:比例为 0 或可视带太矮时退回落点线", () => {
    expect(bandLineOf(root, 196, 0)).toBe(196 + SECTION_OFFSET_PX);
    expect(bandLineOf(root, 560, 0.25)).toBe(560 + SECTION_OFFSET_PX);
  });
});

describe("readSections", () => {
  function sections(): Map<string, HTMLElement> {
    const a = document.createElement("section");
    const b = document.createElement("section");
    root.append(a, b);
    setRect(a, ROOT_TOP + 120, ROOT_TOP + 250);
    setRect(b, ROOT_TOP + 250, ROOT_TOP + 900);
    return new Map([
      ["a", a],
      ["b", b],
    ]);
  }

  it("位置相对判定线;缺省时可见带也从判定线算", () => {
    expect(readSections(sections(), root, 300)).toEqual([
      { id: "a", top: -180, visible: false },
      { id: "b", top: -50, visible: true },
    ]);
  });

  it("可见带单独从落点线算:整块在判定线以上的短分区仍算看得见", () => {
    expect(readSections(sections(), root, 300, 100)).toEqual([
      { id: "a", top: -180, visible: true },
      { id: "b", top: -50, visible: true },
    ]);
  });
});

describe("到站补落一刀", () => {
  let section: HTMLElement;
  let scrolls: ScrollToOptions[];

  beforeEach(() => {
    scrolls = [];
    Object.defineProperty(root, "scrollTop", { value: 400, configurable: true });
    Object.defineProperty(root, "scrollTo", { configurable: true, value: (options: ScrollToOptions) => scrolls.push(options) });
    section = document.createElement("section");
    root.append(section);
  });

  it("顶边没压在落点线上就按现量的线再落一次(直接算 scrollTop)", () => {
    setRect(section, ROOT_TOP + LINE + 36, ROOT_TOP + LINE + 436);
    expect(relandSection(root, section, LINE)).toBe(true);
    expect(scrolls).toEqual([{ top: 400 + 36, behavior: "auto" }]);
  });

  it("已经压在线上(容差以内)就不动", () => {
    setRect(section, ROOT_TOP + LINE + LAND_EPSILON_PX, ROOT_TOP + LINE + 400);
    expect(relandSection(root, section, LINE)).toBe(false);
    setRect(section, ROOT_TOP + LINE - LAND_EPSILON_PX, ROOT_TOP + LINE + 400);
    expect(relandSection(root, section, LINE)).toBe(false);
    expect(scrolls).toEqual([]);
  });

  it("分区在线上方时也落回来,且落点不为负;没有分区时什么也不做", () => {
    setRect(section, ROOT_TOP - 900, ROOT_TOP - 500);
    expect(relandSection(root, section, LINE)).toBe(true);
    expect(scrolls).toEqual([{ top: 0, behavior: "auto" }]);
    expect(relandSection(root, null, LINE)).toBe(false);
  });

  it("文档自身滚动时落到 window 上", () => {
    const calls: ScrollToOptions[] = [];
    const original = window.scrollTo;
    window.scrollTo = ((options: ScrollToOptions) => calls.push(options)) as typeof window.scrollTo;
    setRect(section, LINE + 36, LINE + 436);
    expect(relandSection(null, section, LINE)).toBe(true);
    window.scrollTo = original;
    expect(calls).toEqual([{ top: window.scrollY + 36, behavior: "auto" }]);
  });
});

describe("滚到底与列尾空白", () => {
  it("到底留 1px 容差", () => {
    Object.defineProperty(root, "scrollHeight", { value: 2000, configurable: true });
    Object.defineProperty(root, "clientHeight", { value: 600, configurable: true });
    Object.defineProperty(root, "scrollTop", { value: 1399, configurable: true });
    expect(atScrollEnd(root)).toBe(true);
    Object.defineProperty(root, "scrollTop", { value: 1390, configurable: true });
    expect(atScrollEnd(root)).toBe(false);
  });

  it("列尾空白 = 可视带(落点线以下)− 末个分区的高度,不为负", () => {
    const last = document.createElement("section");
    root.append(last);
    setRect(last, 0, 120);
    expect(tailSpace(root, last, LINE)).toBe(600 - LINE - 120);
    setRect(last, 0, 900);
    expect(tailSpace(root, last, LINE)).toBe(0);
    expect(tailSpace(root, null, LINE)).toBe(0);
  });
});
