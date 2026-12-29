// @vitest-environment happy-dom
/**
 * 用户风险:同一列表里某行右侧放了 xs 链接按钮(24px)、比标题行盒(22px)高,整行高出 2px,
 * 并排两列列表的分隔线错开;或者把有辅助行 / 换行标题 / below 的正常高行误报成不等高。
 * 几何夹具同 `testing-playwright.forms.behavior.test.ts`(假布局见 forms-test-support.ts);真实浏览器里的数值由陈列站巡检负责。
 */
import { describe, expect, it } from "vitest";

import { auditListsInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const LINE = '{"lineHeight":"22px"}';

interface RowSpec {
  top: number;
  height: number;
  titleHeight?: number;
  meta?: boolean;
  trailingMeta?: boolean;
  below?: number;
  /** below 里的内容(如嵌套列表);给了就替代空的 below 盒内容。 */
  belowHtml?: string;
  exiting?: boolean;
  attrs?: string;
}

/** 一行:li > 网格(前导格 + 内容)[+ below];前导格 22px 高、与标题首行同中线,只让 list-row-height 起作用。 */
const metaOf = (on: boolean, top: number) => (on ? `<span data-part="list-row-meta" data-rect="0,${top + 22},300,18"></span>` : "");
const trailingMetaOf = (on: boolean, top: number) =>
  on ? `<span data-part="list-row-trailing-meta" data-rect="300,${top + 22},60,18"></span>` : "";
const belowOf = (below: number, top: number, html: string) =>
  below > 0 ? `<div data-part="list-row-below" data-rect="0,${top},360,${below}">${html}</div>` : "";

function row({ top, height, titleHeight = 22, meta = false, trailingMeta = false, below = 0, belowHtml = "", exiting = false, attrs = "" }: RowSpec) {
  const state = exiting ? 'data-exiting="true"' : "";
  return (
    `<li data-part="list-row" ${state} ${attrs} data-rect="0,${top},360,${height + below}">` +
    `<div data-rect="0,${top},360,${height}">` +
    `<span data-part="list-row-leading" data-rect="0,${top + 4},0,22"></span>` +
    `<span data-part="list-row-content" data-rect="0,${top + 4},300,${titleHeight}">` +
    `<span data-part="list-row-title" data-style='${LINE}' data-rect="0,${top + 4},300,${titleHeight}"></span>${metaOf(meta, top)}</span>` +
    `<span data-part="list-row-trailing" data-rect="300,${top + 4},60,22">${trailingMetaOf(trailingMeta, top)}</span>` +
    `</div>${belowOf(below, top + height, belowHtml)}</li>`
  );
}

const list = (rows: string[]) => `<ul data-part="list" data-rect="0,0,360,400">${rows.join("")}</ul>`;

describe("list-row-height", () => {
  it("flags the single-line row whose trailing xs buttons make it 2px taller than text-only rows", () => {
    mount(list([row({ top: 0, height: 30 }), row({ top: 30, height: 32 }), row({ top: 62, height: 30 })]));
    const violations = auditListsInPage();
    expect(rules(violations)).toEqual(["list-row-height"]);
    expect(violations[0]?.delta).toBe(2);
    expect(violations[0]?.detail).toBe("height 32.0 vs 30.0");
    expect(violations[0]?.selector).toBe('[data-part="list-row"]#1');
  });

  it("tolerance boundary: 1px passes, 2px fails", () => {
    mount(list([row({ top: 0, height: 30 }), row({ top: 30, height: 31 })]));
    expect(auditListsInPage()).toEqual([]);
    mount(list([row({ top: 0, height: 30 }), row({ top: 30, height: 32 })]));
    expect(rules(auditListsInPage())).toEqual(["list-row-height"]);
  });

  it("passes when every single-line row has the same height (trailing controls sit inside the line box)", () => {
    mount(list([row({ top: 0, height: 30 }), row({ top: 30, height: 30 }), row({ top: 60, height: 30 })]));
    expect(auditListsInPage()).toEqual([]);
  });

  it("ignores two-line rows: visible meta, trailing meta, wrapped title, below content, exiting rows", () => {
    mount(
      list([
        row({ top: 0, height: 30 }),
        row({ top: 30, height: 48, meta: true }),
        row({ top: 78, height: 48, trailingMeta: true }),
        row({ top: 126, height: 52, titleHeight: 44 }),
        row({ top: 178, height: 30, below: 28 }),
        row({ top: 236, height: 12, exiting: true }),
      ]),
    );
    expect(auditListsInPage()).toEqual([]);
  });

  it("compares single-line rows of the same size across lists (side-by-side columns), not across sizes; respects data-align-ignore", () => {
    const sized = (size: string, rows: string[]) => `<ul data-part="list" data-size="${size}" data-rect="0,0,360,400">${rows.join("")}</ul>`;
    mount(sized("sm", [row({ top: 0, height: 31 }), row({ top: 31, height: 31 })]) + sized("sm", [row({ top: 0, height: 33 }), row({ top: 33, height: 33 })]));
    expect(rules(auditListsInPage())).toEqual(["list-row-height", "list-row-height"]);
    mount(sized("sm", [row({ top: 0, height: 30 }), row({ top: 30, height: 30 })]) + sized("md", [row({ top: 0, height: 40 }), row({ top: 40, height: 40 })]));
    expect(auditListsInPage()).toEqual([]);
    mount(`<div data-align-ignore="list-row-height">${list([row({ top: 0, height: 30 }), row({ top: 30, height: 32 })])}</div>`);
    expect(auditListsInPage()).toEqual([]);
  });

  it("a nested list with meta rows inside below does not turn the parent row into a two-line row", () => {
    const nested = `<ul data-part="list" data-rect="0,32,360,48">${row({ top: 32, height: 48, meta: true })}</ul>`;
    mount(list([row({ top: 0, height: 30 }), row({ top: 30, height: 32, below: 48, belowHtml: nested })]));
    const violations = auditListsInPage();
    expect(rules(violations)).toEqual(["list-row-height"]);
    expect(violations[0]?.selector).toBe('[data-part="list-row"]#1');
  });

  it("an ignored shorter row is dropped before the baseline, so normal rows do not fail against it", () => {
    mount(list([row({ top: 0, height: 24, attrs: 'data-align-ignore="list-row-height"' }), row({ top: 24, height: 30 }), row({ top: 54, height: 30 })]));
    expect(auditListsInPage()).toEqual([]);
    mount(list([row({ top: 0, height: 24, attrs: 'data-align-ignore="list-row-height"' }), row({ top: 24, height: 30 }), row({ top: 54, height: 32 })]));
    expect(rules(auditListsInPage())).toEqual(["list-row-height"]);
  });

  it("skips hidden rows (visibility hidden or zero height)", () => {
    mount(
      list([
        row({ top: 0, height: 30 }),
        row({ top: 30, height: 40, attrs: `data-style='{"visibility":"hidden"}'` }),
        row({ top: 30, height: 30 }),
        `<li data-part="list-row" data-rect="0,60,360,0"><div data-rect="0,60,360,0"><span data-part="list-row-leading" data-rect="0,60,0,0"></span><span data-part="list-row-title" data-rect="0,60,0,0"></span></div></li>`,
      ]),
    );
    expect(auditListsInPage()).toEqual([]);
  });
});
