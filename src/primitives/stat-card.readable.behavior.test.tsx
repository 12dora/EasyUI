// @vitest-environment node
/**
 * 几何与复制断言测试(真实 Chromium 排版):
 * 1. `readable="inline"` 独立摆放:宽容器里主文与次要文字同一基线且均完整可见,窄容器里次要文字折到主文下方且完整可见;
 * 2. 精确复制:全选 `below` / `inline` / `title` 三种放法时,浏览器选区只包含精确值,不带入约数;
 * 3. `StatCard` 指标卡配对模式(`value` 放 `primary="readable" readable="title"`,标题行右侧 `hint` 放精确值):
 *    1280px 五列与 390px 两列下,4 字标签配 `123,456,789.50` 不截断、等宽数字、精确值可见、卡片等高、数值层 32px、同行基线对齐;
 *    超长标签 + 超长精确值放不下时 `hint` 以省略号截断。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { measureInBrowser } from "../browser-test-utils.mjs";
import { Money } from "./money";
import { Quantity } from "./quantity";
import { StatCard } from "./stat-card";
import { StatGrid } from "./stat-grid";

// 复现 StatGrid / StatCard / Money / Quantity 的布局与字号 token,在真实浏览器里量几何。
const FIXTURE_CSS = [
  "*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif}",
  ".grid{display:grid}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}",
  ".workspace{container:workspace / inline-size}",
  '@container workspace (width >= 60rem){[class~="ws-xl:grid-cols-5"]{grid-template-columns:repeat(5,minmax(0,1fr))}}',
  '[class~="gap-[var(--ui-gap-lg,16px)]"]{gap:16px}[class~="gap-[var(--ui-gap-sm,4px)]"]{gap:4px}',
  ".block{display:block}.flex{display:flex}.inline-flex{display:inline-flex}.inline-grid{display:inline-grid}.flex-col{flex-direction:column}.flex-wrap{flex-wrap:wrap}",
  ".items-center{align-items:center}.items-baseline{align-items:baseline}.items-end{align-items:flex-end}",
  ".gap-1{gap:4px}.gap-2{gap:8px}.gap-x-1\\.5{column-gap:6px}.ml-1{margin-left:4px}.ml-auto{margin-left:auto}.mt-auto{margin-top:auto}",
  ".h-full{height:100%}.min-w-0{min-width:0}.max-w-full{max-width:100%}.shrink-0{flex-shrink:0}",
  '[class~="min-w-[3em]"]{min-width:3em}[class~="shrink-[999]"]{flex-shrink:999}',
  ".relative{position:relative}.overflow-hidden{overflow:hidden}.hidden{display:none}",
  '[class~="p-[var(--ui-card-pad,16px)]"]{padding:16px}',
  ".whitespace-nowrap{white-space:nowrap}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.text-right{text-align:right}",
  ".tabular-nums{font-variant-numeric:tabular-nums}.font-semibold{font-weight:600}.font-normal{font-weight:400}.select-none{user-select:none}",
  ".min-h-7{min-height:28px}.min-h-8{min-height:32px}",
  ".text-body{font-size:14px;line-height:22px}.text-caption{font-size:12px;line-height:18px}",
  ".text-stat{font-size:26px;line-height:32px}",
  '[class~="@container/stat-value"]{container:stat-value / inline-size}',
  '@container stat-value (width <= 12rem){[class~="@max-[12rem]/stat-value:text-page-title"]{font-size:22px}}',
  ".sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}",
].join("");

function doc(markup: string): string {
  return `<!doctype html><html><head><style>${FIXTURE_CSS}</style></head><body>${markup}</body></html>`;
}

describe("readable=inline 独立几何(两档宽度)", () => {
  it("宽容器里主文与次要文字同一基线且均完整可见,窄容器里次要文字折到下一行且不被裁切", async () => {
    const markup = renderToStaticMarkup(
      <>
        <div id="wide" style={{ width: 400 }} className="overflow-hidden text-stat font-semibold">
          <Money value={123_456_789.5} currency="CNY" primary="readable" readable="inline" />
        </div>
        <div id="narrow" style={{ width: 120 }} className="overflow-hidden text-stat font-semibold">
          <Money value={123_456_789.5} currency="CNY" primary="readable" readable="inline" />
        </div>
      </>,
    );
    const result = await measureInBrowser(doc(markup), (page) =>
      page.evaluate(() => {
        const measure = (id: string) => {
          const root = document.getElementById(id)!;
          const rr = root.getBoundingClientRect();
          const main = root.querySelector<HTMLElement>('[data-part="money"]')!;
          const sec = root.querySelector<HTMLElement>('[data-part="money-readable"]')!;
          const mr = main.getBoundingClientRect();
          const sr = sec.getBoundingClientRect();
          return {
            mainRight: mr.right,
            mainBottom: mr.bottom,
            secLeft: sr.left,
            secTop: sr.top,
            secVisibleInRoot: sr.height > 0 && sr.bottom <= rr.bottom + 1 && sr.right <= rr.right + 1,
          };
        };
        return { wide: measure("wide"), narrow: measure("narrow") };
      }),
    );

    expect(result.wide.secLeft).toBeGreaterThanOrEqual(result.wide.mainRight - 1);
    expect(result.wide.secTop).toBeLessThan(result.wide.mainBottom);
    expect(result.wide.secVisibleInRoot).toBe(true);
    expect(result.narrow.secTop).toBeGreaterThanOrEqual(result.narrow.mainBottom - 1);
    expect(result.narrow.secVisibleInRoot).toBe(true);
  });
});

describe("精确复制(below / inline / title 三种放法)", () => {
  it("全选整组时,浏览器选区只包含精确值,不含约数主文或约数提示", async () => {
    const markup = renderToStaticMarkup(
      <>
        <div id="m-r-below"><Money value={123_456_789.5} primary="readable" readable="below" /></div>
        <div id="m-r-inline"><Money value={123_456_789.5} primary="readable" readable="inline" /></div>
        <div id="m-r-title"><Money value={123_456_789.5} primary="readable" readable="title" /></div>
        <div id="m-e-below"><Money value={123_456_789.5} readable="below" /></div>
        <div id="q-r-below"><Quantity value={1_234_567.89} unit="kg" weight="kg" decimals={2} primary="readable" readable="below" /></div>
        <div id="q-r-title"><Quantity value={1_234_567.89} unit="kg" weight="kg" decimals={2} primary="readable" readable="title" /></div>
      </>,
    );
    const copied = await measureInBrowser(doc(markup), (page) =>
      page.evaluate(() => {
        const selectText = (id: string) => {
          const el = document.getElementById(id)!;
          const range = document.createRange();
          range.selectNodeContents(el);
          const sel = window.getSelection()!;
          sel.removeAllRanges();
          sel.addRange(range);
          return sel.toString().trim();
        };
        return {
          mrBelow: selectText("m-r-below"),
          mrInline: selectText("m-r-inline"),
          mrTitle: selectText("m-r-title"),
          meBelow: selectText("m-e-below"),
          qrBelow: selectText("q-r-below"),
          qrTitle: selectText("q-r-title"),
        };
      }),
    );

    expect(copied.mrBelow).toBe("123,456,789.50");
    expect(copied.mrInline).toBe("123,456,789.50");
    expect(copied.mrTitle).toBe("123,456,789.50");
    expect(copied.meBelow).toBe("123,456,789.50");
    expect(copied.qrBelow).toBe("1,234,567.89\u00a0kg");
    expect(copied.qrTitle).toBe("1,234,567.89\u00a0kg");
  });
});

describe("StatCard 指标卡配对模式(value 放主单位,hint 放精确值)", () => {
  function gridHtml(width: number): string {
    const markup = renderToStaticMarkup(
      <div className="workspace" style={{ width }}>
        <StatGrid columns={5} stagger={false}>
          <StatCard label="基准卡" value="128" unit="单" testId="c0" />
          <StatCard label="累计营收" hint="123,456,789.50" value={<Money value={123_456_789.5} primary="readable" readable="title" />} testId="c1" />
          <StatCard label="本月回款" hint={<Money value={12_345_000} />} value={<Money value={12_345_000} primary="readable" readable="title" />} testId="c2" />
          <StatCard label="净现金流" hint="−999,999,999,999.99" value={<Money value={-999_999_999_999.99} primary="readable" readable="title" />} testId="c3" />
          <StatCard label="发货重量" hint="1,234,567.89 kg" value={<Quantity value={1_234_567.89} unit="kg" weight="kg" decimals={2} primary="readable" readable="title" />} testId="c4" />
        </StatGrid>
      </div>,
    );
    return doc(markup);
  }

  for (const [label, width] of [
    ["1280px 五列", 1280],
    ["390px 两列", 390],
  ] as const) {
    it(`${label}:4 字标签配 123,456,789.50 精确值可见且不截断,卡片等高、基线对齐、无溢出`, async () => {
      const result = await measureInBrowser(gridHtml(width), (page) =>
        page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-part="stat-card"]'));
          const baselineOf = (el: HTMLElement) => {
            const probe = document.createElement("span");
            probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
            el.appendChild(probe);
            const y = probe.getBoundingClientRect().bottom;
            probe.remove();
            return y;
          };
          return cards.map((card) => {
            const value = card.querySelector<HTMLElement>('[data-part="value"]')!;
            const num = card.querySelector<HTMLElement>('[data-part="value-number"]')!;
            const hint = card.querySelector<HTMLElement>('[data-part="hint"]');
            const labelEl = card.querySelector<HTMLElement>('[data-part="label-text"]')!;
            const cr = card.getBoundingClientRect();
            const hr = hint?.getBoundingClientRect();
            return {
              id: card.dataset.testId,
              cardTop: Math.round(cr.top),
              cardHeight: Math.round(cr.height),
              valueHeight: Math.round(value.getBoundingClientRect().height),
              baseline: Math.round(baselineOf(num)),
              cardOverflows: card.scrollWidth > card.clientWidth,
              hintVisible: hr ? hr.width > 0 && hr.height > 0 && hr.right <= cr.right + 1 : null,
              hintTruncated: hint ? hint.scrollWidth > hint.clientWidth : null,
              hintTabular: hint ? getComputedStyle(hint).fontVariantNumeric.includes("tabular-nums") : null,
              hintTextOverflow: hint ? getComputedStyle(hint).textOverflow : null,
              labelTruncated: labelEl.scrollWidth > labelEl.clientWidth,
            };
          });
        }),
      );

      const baseHeight = result[0].cardHeight;
      for (const card of result) {
        expect(card.cardHeight, `${card.id} height`).toBe(baseHeight);
        expect(card.valueHeight, `${card.id} valueHeight`).toBe(32);
        expect(card.cardOverflows, `${card.id} cardOverflows`).toBe(false);
        if (card.hintVisible !== null) {
          expect(card.hintVisible, `${card.id} hintVisible`).toBe(true);
          expect(card.hintTabular, `${card.id} hintTabular`).toBe(true);
          expect(card.hintTextOverflow, `${card.id} hintTextOverflow`).toBe("ellipsis");
        }
      }

      // c1(4 字标签 + 123,456,789.50)与 c2(4 字标签 + 12,345,000.00):在 1280px 五列与 390px 两列均不截断
      const c1 = result.find((c) => c.id === "c1")!;
      const c2 = result.find((c) => c.id === "c2")!;
      expect(c1.hintTruncated, `${label} c1 hintTruncated`).toBe(false);
      expect(c1.labelTruncated, `${label} c1 labelTruncated`).toBe(false);
      expect(c2.hintTruncated, `${label} c2 hintTruncated`).toBe(false);
      expect(c2.labelTruncated, `${label} c2 labelTruncated`).toBe(false);

      // 同行基线对齐
      const byRow = new Map<number, typeof result>();
      for (const card of result) {
        const list = byRow.get(card.cardTop) ?? [];
        list.push(card);
        byRow.set(card.cardTop, list);
      }
      for (const row of byRow.values()) {
        const baselines = row.map((c) => c.baseline);
        expect(Math.max(...baselines) - Math.min(...baselines)).toBeLessThanOrEqual(1);
      }
    });
  }
});
