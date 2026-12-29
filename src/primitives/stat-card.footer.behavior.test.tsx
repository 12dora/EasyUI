// @vitest-environment happy-dom
/**
 * 用户风险:指标卡的数据范围说明单独占一行并被拉到卡底、同一行卡片高低不一、数字下面一块空白;
 * 说明把标签挤没、或折到第二行把数值线错开。这些不会报错,只能在这里钉住(纯 class / DOM 契约)。
 */
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Delta, StatCard } from "./stat-card";
import { StatGrid } from "./stat-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  installReducedMotion(true);
  view = await mount(node);
  return view;
}

/** 取 `data-part` 子节点;找不到直接抛错(免得断言里一串可选链)。 */
function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

describe("StatCard 标题行说明(hint)", () => {
  it("数据范围说明(hint)在标题行右侧:与标签同一行、12px 弱化色、ml-auto 贴右;不进页脚,只有说明的卡没有页脚带", async () => {
    const { host } = await render(
      <>
        <StatCard label="合同超发" value={3} unit="条" hint="近 30 天" testId="only" />
        <StatCard label="本季预估提成" value={8} icon={<svg data-icon />} delta={<Delta value={0.05} caption="较上季同期" />} hint="2026年第3季度" testId="both" />
      </>,
    );
    for (const id of ["only", "both"]) {
      const card = byTestId(host, id);
      const row = partOf(card, "label");
      const hint = partOf(card, "hint");
      // 说明是标题行的直接子节点、最后一个(右侧);标签文字在它前面。
      expect(hint.parentElement).toBe(row);
      expect(row.lastElementChild).toBe(hint);
      expect(hint.previousElementSibling?.getAttribute("data-part")).toBe("label-text");
      expect(hint.className.split(/\s+/)).toEqual(expect.arrayContaining(["ml-auto", "text-right", "text-caption", "text-ink-faint"]));
      expect(hint.className).not.toContain("absolute");
      expect(partOf(card, "footer").querySelector("[data-part='hint']")).toBeNull();
    }
    expect(partOf(byTestId(host, "only"), "hint").textContent).toBe("近 30 天");
    // 只有说明:页脚是默认不显示的空带(hidden),不占高度。
    const bare = partOf(byTestId(host, "only"), "footer");
    expect(bare.dataset.statFooter).toBe("empty");
    expect(bare.className.split(/\s+/)).toContain("hidden");
    expect(bare.className.split(/\s+/)).not.toContain("flex");
    expect(partOf(byTestId(host, "both"), "footer").dataset.statFooter).toBe("filled");
  });

  it("窄卡(手机两列)的确定规则:标题行永不折行,说明先省略(收缩权重 999,最窄 3em),之后才轮到标签省略", async () => {
    const { host } = await render(<StatCard label="华东区域重点客户季度累计回款金额" value={12} hint="数据截至 2026-10-17 10:30" testId="kpi" />);
    const row = partOf(byTestId(host, "kpi"), "label");
    const rowClasses = row.className.split(/\s+/);
    // 单行:不换行、固定 28px 行高槽;说明不会折到标签下面把数值线顶下去。
    expect(rowClasses).toEqual(expect.arrayContaining(["flex", "items-center", "min-h-7"]));
    expect(rowClasses).not.toContain("flex-wrap");
    expect(rowClasses).not.toContain("flex-col");
    const hint = partOf(row, "hint").className.split(/\s+/);
    // 两边都是单行省略;说明的收缩权重远大于标签(缺省 1),并保留 3em 的下限。
    expect(hint).toEqual(expect.arrayContaining(["truncate", "min-w-[3em]", "shrink-[999]"]));
    const label = partOf(row, "label-text").className.split(/\s+/);
    expect(label).toEqual(expect.arrayContaining(["truncate", "min-w-0"]));
    expect(label.some((c) => c.startsWith("shrink-") || c.startsWith("grow") || c.startsWith("flex-"))).toBe(false);
  });
});

/** happy-dom 不排版:给 HTMLElement 原型装上固定尺寸,模拟标签与说明都被截断;返回还原函数。 */
function fakeTruncated(): () => void {
  const sizes = { scrollWidth: 300, clientWidth: 100, scrollHeight: 20, clientHeight: 20 };
  const originals = Object.keys(sizes).map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
  for (const [key, value] of Object.entries(sizes)) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
  return () => {
    for (const [key, original] of originals) {
      if (original) Object.defineProperty(HTMLElement.prototype, key, original);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    }
  };
}

const tabStops = (host: ParentNode) => Array.from(host.querySelectorAll<HTMLElement>("a[href], button, [tabindex]")).filter((el) => el.tabIndex >= 0);

const LONG_LABEL = "华东区域重点客户季度累计回款金额";
const LONG_HINT = "数据截至 2026-10-17 10:30";
const tooltips = () => Array.from(document.body.querySelectorAll("[role='tooltip']"));

/** 在标签与说明都被截断的前提下跑一段断言,结束后还原尺寸桩。 */
async function withBothTruncated(run: () => Promise<void>): Promise<void> {
  const restore = fakeTruncated();
  try {
    await run();
  } finally {
    restore();
  }
}

describe("StatCard 标题行 · 整行一个全文浮层", () => {
  it("可点卡片(onClick):只有卡片一个 Tab 停顿;聚焦 / 悬停卡片只出一个浮层,内容是「标签 · 说明」", async () => {
    await withBothTruncated(async () => {
      const { host } = await render(<StatCard label={LONG_LABEL} value={12} hint={LONG_HINT} onClick={() => undefined} aria-label="查看回款" testId="kpi" />);
      const stops = tabStops(host);
      expect(stops).toHaveLength(1);
      const button = stops[0]!;
      expect(button.getAttribute("role")).toBe("button");
      const card = byTestId(host, "kpi");
      for (const part of ["label", "label-text", "hint"]) expect(partOf(card, part).hasAttribute("tabindex")).toBe(false);
      await act(async () => button.focus());
      expect(tooltips()).toHaveLength(1);
      expect(tooltips()[0]?.textContent).toBe(`${LONG_LABEL} · ${LONG_HINT}`);
      expect(tooltips()[0]?.getAttribute("data-test-id")).toBe("kpi-label-tooltip");
      await act(async () => button.blur());
      expect(tooltips()).toHaveLength(0);
      await act(async () => {
        button.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
      });
      expect(tooltips()).toHaveLength(1);
      expect(tooltips()[0]?.textContent).toBe(`${LONG_LABEL} · ${LONG_HINT}`);
    });
  });

  it("可点卡片(href):同样只有链接一个 Tab 停顿、一个浮层", async () => {
    await withBothTruncated(async () => {
      const { host } = await render(<StatCard label={LONG_LABEL} value={12} hint={LONG_HINT} href="/ar" testId="kpi" />);
      const stops = tabStops(host);
      expect(stops).toHaveLength(1);
      expect(stops[0]?.tagName).toBe("A");
      await act(async () => stops[0]!.focus());
      expect(tooltips()).toHaveLength(1);
      expect(tooltips()[0]?.textContent).toBe(`${LONG_LABEL} · ${LONG_HINT}`);
    });
  });

  it("静态卡片:标题行自己是唯一的 Tab 停顿(标签 / 说明不各自可聚焦);聚焦 / 悬停只出一个合并浮层", async () => {
    await withBothTruncated(async () => {
      const { host } = await render(<StatCard label={LONG_LABEL} value={12} hint={LONG_HINT} testId="kpi" />);
      const card = byTestId(host, "kpi");
      const row = partOf(card, "label");
      expect(tabStops(host)).toEqual([row]);
      expect(row.getAttribute("data-truncated")).toBe("true");
      expect(partOf(card, "label-text").hasAttribute("tabindex")).toBe(false);
      expect(partOf(card, "hint").hasAttribute("tabindex")).toBe(false);
      await act(async () => row.focus());
      expect(tooltips()).toHaveLength(1);
      expect(tooltips()[0]?.textContent).toBe(`${LONG_LABEL} · ${LONG_HINT}`);
      await act(async () => row.blur());
      expect(tooltips()).toHaveLength(0);
      await act(async () => {
        // React 的 onPointerEnter 由冒泡的 pointerover 合成(从卡片外移入)。
        row.dispatchEvent(new PointerEvent("pointerover", { pointerType: "mouse", bubbles: true, relatedTarget: document.body }));
      });
      expect(tooltips()).toHaveLength(1);
    });
  });

  it("没有说明:浮层只有标签全文;没截断:标题行不可聚焦、不出浮层", async () => {
    await withBothTruncated(async () => {
      const { host } = await render(<StatCard label={LONG_LABEL} value={12} testId="kpi" />);
      const row = partOf(byTestId(host, "kpi"), "label");
      await act(async () => row.focus());
      expect(tooltips()).toHaveLength(1);
      expect(tooltips()[0]?.textContent).toBe(LONG_LABEL);
    });
    await view?.unmount();
    const { host } = await render(<StatCard label="回款" value={12} hint="近 30 天" testId="kpi" />);
    const row = partOf(byTestId(host, "kpi"), "label");
    expect(row.hasAttribute("tabindex")).toBe(false);
    expect(tabStops(host)).toHaveLength(0);
    expect(tooltips()).toHaveLength(0);
  });
});

/** 只让说明(`data-part="hint"`)被截断,其余节点都放得下;返回还原函数。 */
function fakeOnlyHintTruncated(): () => void {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
  const originalClient = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "hint" ? 300 : 80;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 100 });
  return () => {
    if (original) Object.defineProperty(HTMLElement.prototype, "scrollWidth", original);
    if (originalClient) Object.defineProperty(HTMLElement.prototype, "clientWidth", originalClient);
  };
}

describe("StatCard 标题行 · 说明被拿掉", () => {
  it("说明被截断 → 说明拿掉、标签放得下:不留浮层,也不留多余的 Tab 停顿", async () => {
    const restore = fakeOnlyHintTruncated();
    try {
      const mounted = await render(<StatCard label="回款" value={12} hint={LONG_HINT} testId="kpi" />);
      const row = partOf(byTestId(mounted.host, "kpi"), "label");
      // 前提:说明截断时标题行是一个 Tab 停顿、聚焦出浮层。
      expect(tabStops(mounted.host)).toEqual([row]);
      await act(async () => row.focus());
      expect(tooltips()).toHaveLength(1);
      await mounted.rerender(<StatCard label="回款" value={12} testId="kpi" />);
      expect(byTestId(mounted.host, "kpi").querySelector("[data-part='hint']")).toBeNull();
      expect(tooltips()).toHaveLength(0);
      expect(row.hasAttribute("tabindex")).toBe(false);
      expect(row.hasAttribute("data-truncated")).toBe(false);
      expect(tabStops(mounted.host)).toHaveLength(0);
      await act(async () => {
        row.dispatchEvent(new PointerEvent("pointerover", { pointerType: "mouse", bubbles: true, relatedTarget: document.body }));
      });
      expect(tooltips()).toHaveLength(0);
    } finally {
      restore();
    }
  });
});

describe("StatCard 页脚", () => {
  it("页脚是一行 flex:涨跌在左不压缩,对比文字跟在后面省略,趋势图列 ml-auto 靠右只拿剩下的宽度,不绝对定位、不叠", async () => {
    const { host } = await render(
      <StatCard label="销量" value={12} delta={<Delta value={0.1} caption="较上月" />} footnote="本年 ¥1.2亿 · 同比 +10.0%" trend={[1, 3, 2, 5]} testId="kpi" />,
    );
    const footer = partOf(byTestId(host, "kpi"), "footer");
    expect(footer.className.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "whitespace-nowrap", "text-caption", "text-ink-faint"]));
    expect(Array.from(footer.children).map((el) => el.getAttribute("data-part"))).toEqual(["footer-start", "footnote", "trend"]);
    const start = partOf(footer, "footer-start");
    expect(start.className.split(/\s+/)).toContain("shrink-0");
    expect(start.textContent).toContain("+10.0%");
    const note = partOf(footer, "footnote");
    expect(note.textContent).toBe("本年 ¥1.2亿 · 同比 +10.0%");
    expect(note.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-0", "truncate"]));
    const trend = partOf(footer, "trend");
    expect(trend.className).toContain("easy-stat-trend");
    expect(trend.className).toContain("ml-auto");
    expect(trend.className).toContain("min-w-0");
    // 在流内、不绝对定位;宽度由 theme.css 的 flex 规则分配,不写死。
    expect(trend.className).not.toContain("shrink-0");
    expect(trend.className).not.toContain("w-24");
    expect(trend.className).toContain("h-7");
    expect(trend.className).not.toContain("absolute");
    expect(trend.querySelector("svg")).not.toBeNull();
    // 数据范围说明不在页脚里。
    expect(footer.querySelector("[data-part='hint']")).toBeNull();
  });

  it("没有涨跌 / 对比文字 / 趋势的卡:页脚是默认不显示的空带(hidden、无内容、对读屏隐藏),单独摆放不留空白", async () => {
    const { host } = await render(<StatCard label="周报条数" value={5} unit="条" footnote="" testId="kpi" />);
    const footer = partOf(byTestId(host, "kpi"), "footer");
    const classes = footer.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["hidden", "mt-auto", "min-h-7", "shrink-0"]));
    expect(classes).not.toContain("flex");
    expect(footer.dataset.statFooter).toBe("empty");
    expect(footer.getAttribute("aria-hidden")).toBe("true");
    expect(footer.childElementCount).toBe(0);
    expect(footer.textContent).toBe("");
  });

  it("StatGrid:有一张卡带页脚内容就显示全部空带(:has,等高);整组都没有(含只有说明的卡)就都没有带", async () => {
    const { host } = await render(
      <StatGrid columns={2} testId="grid">
        <StatCard label="周报条数" value={5} testId="a" />
        <StatCard label="合同超发" value={8} hint="近 30 天" testId="b" />
      </StatGrid>,
    );
    const grid = byTestId(host, "grid");
    // 规则写在网格上:存在 filled 页脚 → empty 页脚 display:flex(纯 CSS,不靠 JS 数子节点)。
    expect(grid.className.split(/\s+/)).toContain("[&:has([data-stat-footer=filled])_[data-stat-footer=empty]]:flex");
    expect(grid.querySelectorAll("[data-stat-footer='empty']")).toHaveLength(2);
    expect(grid.querySelector("[data-stat-footer='filled']")).toBeNull();
    for (const footer of grid.querySelectorAll("[data-stat-footer='empty']")) expect(footer.className.split(/\s+/)).toContain("hidden");
    await view?.unmount();
    const mixed = await render(
      <StatGrid columns={2} testId="grid">
        <StatCard label="本月发货" value={3} footnote="本年 ¥1.2亿 · 同比 +10.0%" testId="a" />
        <StatCard label="待录入 ERP" value={4} testId="b" />
      </StatGrid>,
    );
    // 有一张带对比文字:网格里存在 filled 页脚,规则命中,另一张的空带被显示(两张等高)。
    expect(byTestId(mixed.host, "grid").querySelectorAll("[data-stat-footer='filled']")).toHaveLength(1);
    expect(byTestId(mixed.host, "grid").querySelectorAll("[data-stat-footer='empty']")).toHaveLength(1);
  });

  it("loading 时页脚骨架也占 28px 带并贴底", async () => {
    const { host } = await render(<StatCard label="回款" value={10} delta={<Delta value={0.1} caption="较上月" />} loading testId="kpi" />);
    const footer = partOf(byTestId(host, "kpi"), "footer");
    expect(footer.className.split(/\s+/)).toEqual(expect.arrayContaining(["mt-auto", "min-h-7", "items-center"]));
    expect(footer.dataset.statFooter).toBe("filled");
    expect(footer.querySelector(".animate-shimmer")).not.toBeNull();
    expect(footer.textContent).toBe("");
  });

  it("theme.css:趋势图列挤时先让(收缩权重 100),分到的宽度窄于整条折线 6rem 时藏起折线", () => {
    const theme = readFileSync(new NodeURL("../theme.css", import.meta.url), "utf8");
    expect(theme).toMatch(/\.easy-stat-trend\s*\{\s*flex:\s*0 100 6rem;\s*container:\s*easy-stat-trend\s*\/\s*inline-size;/);
    expect(theme).toMatch(/@container easy-stat-trend \(width < 6rem\)\s*\{\s*\.easy-stat-trend > \*\s*\{\s*display:\s*none;/);
  });
});

describe("StatCard 同行等高", () => {
  it("同一行混排(趋势+涨跌 / 只有涨跌 / 涨跌+对比文字 / 只有说明):每张卡都有贴底、不拉伸的 28px 页脚带槽,槽间距随行距", async () => {
    const { host } = await render(
      <StatGrid columns={4} testId="row">
        <StatCard label="逾期金额" value={12} delta={<Delta value={0.1} caption="较上月末" />} trend={[1, 3, 2, 5]} tone="attention" testId="trend" />
        <StatCard label="本季预估提成" value={8} delta={<Delta value={0.05} caption="较上季同期" />} hint="2026年第3季度" testId="delta" />
        <StatCard label="本月上门拜访" value={9} delta={<Delta value={-0.02} caption="较上月" />} footnote="目标 20" testId="note" />
        <StatCard label="合同超发" value={4} unit="条" hint="近 30 天" testId="bare" />
      </StatGrid>,
    );
    for (const item of byTestId(host, "row").querySelectorAll("[data-part='stat-grid-item']")) {
      expect(item.className.split(/\s+/)).toContain("h-full");
    }
    for (const id of ["trend", "delta", "note", "bare"]) {
      const card = byTestId(host, id);
      const surface = card.className.split(/\s+/);
      expect(surface).toEqual(expect.arrayContaining(["flex", "flex-col", "gap-[var(--ui-gap-sm,4px)]", "h-full"]));
      // 槽间距不再写死 8px。
      expect(surface).not.toContain("gap-2");
      // 四张卡的直接子槽完全一样:标题行 / 数值 / 页脚 —— 网格显示空带后自然等高,数值紧跟标题行。
      expect(Array.from(card.children).map((el) => el.getAttribute("data-part")).filter((part) => part !== "tone-bar")).toEqual(["label", "value", "footer"]);
      expect(partOf(card, "label").className.split(/\s+/)).toContain("min-h-7");
      expect(partOf(card, "value").className.split(/\s+/)).toContain("min-h-8");
      const footer = partOf(card, "footer").className.split(/\s+/);
      expect(footer).toEqual(expect.arrayContaining(["mt-auto", "min-h-7", "shrink-0", "items-center"]));
      expect(footer).not.toContain("items-end");
      expect(footer).not.toContain("mt-2");
      // 带高固定,不随卡片拉伸变高。
      expect(footer).not.toContain("flex-1");
      expect(footer).not.toContain("grow");
    }
    expect(partOf(byTestId(host, "bare"), "footer").dataset.statFooter).toBe("empty");
    expect(partOf(byTestId(host, "note"), "footer").dataset.statFooter).toBe("filled");
    // 对比文字单行省略,排在涨跌之后。
    const note = partOf(byTestId(host, "note"), "footnote");
    expect(note.className).toContain("truncate");
    expect(note.previousElementSibling?.getAttribute("data-part")).toBe("footer-start");
  });
});
