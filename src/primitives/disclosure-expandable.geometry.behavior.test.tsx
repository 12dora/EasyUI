// @vitest-environment node
/**
 * 真实浏览器几何回归:验证 Disclosure 与 ExpandableList 在窄宽(触发换行与省略)与宽宽两个宽度下
 * 尺寸非零、窄宽确实发生折行/截断且不产生水平溢出。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { measureInBrowser } from "../browser-test-utils.mjs";
import { Disclosure } from "./disclosure";
import { ExpandableList } from "./expandable-list";

const FIXTURE_CSS = [
  "*{box-sizing:border-box}body{margin:0;font-family:sans-serif;font-size:14px;line-height:20px}",
  ".flex{display:flex}.inline-flex{display:inline-flex}.flex-col{flex-direction:column}.flex-1{flex:1 1 0%}",
  ".items-center{align-items:center}.justify-start{justify-content:flex-start}.min-w-0{min-width:0}.shrink-0{flex-shrink:0}",
  ".ml-auto{margin-left:auto}.gap-2{gap:8px}.gap-1\\.5{gap:6px}.pt-2{padding-top:8px}.mt-1\\.5{margin-top:6px}",
  ".truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.text-left{text-align:left}",
  ".easy-collapse{display:grid}.easy-collapse-open{grid-template-rows:1fr;opacity:1}.easy-collapse-inner{min-height:0;min-width:0}",
  "button{border:0;background:transparent;padding:0;font:inherit}",
].join("");

function doc(markup: string): string {
  return `<!doctype html><html><head><style>${FIXTURE_CSS}</style></head><body>${markup}</body></html>`;
}

describe("Disclosure & ExpandableList browser geometry (two widths)", () => {
  it("Disclosure: truncates title & wraps body at 220px without overflowing, fits cleanly at 640px", async () => {
    const content = (
      <Disclosure
        title="这是一段足够长的披露标题用于验证窄宽度下的单行截断效果"
        summary="已提交 12 / 15 项材料"
        extra="待复核"
        trailing={<button type="button">操作</button>}
        defaultOpen
        testId="d"
      >
        <p data-part="body-p" style={{ margin: 0 }}>
          这是一段说明正文，在窄容器下应当折成多行显示，而在宽容器下占据较少行数且不超出外框边界。
        </p>
      </Disclosure>
    );
    const markup = `<div id="narrow" style="width:220px">${renderToStaticMarkup(content)}</div><div id="wide" style="width:640px">${renderToStaticMarkup(content)}</div>`;
    const result = await measureInBrowser(doc(markup), (page) =>
      page.evaluate(() => {
        const measure = (id: string) => {
          const box = document.getElementById(id)!;
          const root = box.querySelector<HTMLElement>("[data-part='disclosure']")!;
          const toggle = box.querySelector<HTMLElement>("[data-part='disclosure-toggle']")!;
          const titleSpan = toggle.querySelector<HTMLElement>("span.truncate")!;
          const extra = box.querySelector<HTMLElement>("[data-part='disclosure-extra']")!;
          const bodyP = box.querySelector<HTMLElement>("[data-part='body-p']")!;
          return {
            rootWidth: root.getBoundingClientRect().width,
            rootOverflows: root.scrollWidth > root.clientWidth,
            toggleRight: toggle.getBoundingClientRect().right,
            extraRight: extra.getBoundingClientRect().right,
            rootRight: root.getBoundingClientRect().right,
            titleTruncated: titleSpan.scrollWidth > titleSpan.clientWidth,
            bodyHeight: bodyP.getBoundingClientRect().height,
          };
        };
        return { narrow: measure("narrow"), wide: measure("wide") };
      }),
      { width: 800, height: 600 },
    );

    expect(result.narrow.rootWidth).toBeGreaterThan(200);
    expect(result.wide.rootWidth).toBeGreaterThan(600);
    expect(result.narrow.rootOverflows).toBe(false);
    expect(result.wide.rootOverflows).toBe(false);
    expect(result.narrow.toggleRight).toBeLessThanOrEqual(result.narrow.rootRight + 1);
    expect(result.narrow.extraRight).toBeLessThanOrEqual(result.narrow.rootRight + 1);
    expect(result.wide.toggleRight).toBeLessThanOrEqual(result.wide.rootRight + 1);
    expect(result.narrow.titleTruncated).toBe(true);
    expect(result.narrow.bodyHeight).toBeGreaterThan(result.wide.bodyHeight);
  });

  it("ExpandableList: wraps rows at 220px and stays within container bounds at both 220px and 640px", async () => {
    const items = [
      "华东区核心客户年度框架合同第一批出库单据明细记录",
      "华南区渠道客户常规补货第二批出库单据明细记录",
      "华北区重点项目第三批出库单据明细记录",
    ];
    const content = (
      <ExpandableList items={items} limit={1} defaultOpen renderItem={(row) => <div key={row} data-part="item">{row}</div>} testId="el" />
    );
    const markup = `<div id="narrow" style="width:220px">${renderToStaticMarkup(content)}</div><div id="wide" style="width:640px">${renderToStaticMarkup(content)}</div>`;
    const result = await measureInBrowser(doc(markup), (page) =>
      page.evaluate(() => {
        const measure = (id: string) => {
          const box = document.getElementById(id)!;
          const root = box.querySelector<HTMLElement>("[data-part='expandable-list']")!;
          const item = box.querySelector<HTMLElement>("[data-part='item']")!;
          const toggle = box.querySelector<HTMLElement>("[data-part='expandable-list-toggle']")!;
          return {
            rootWidth: root.getBoundingClientRect().width,
            rootOverflows: root.scrollWidth > root.clientWidth,
            itemHeight: item.getBoundingClientRect().height,
            toggleRight: toggle.getBoundingClientRect().right,
            rootRight: root.getBoundingClientRect().right,
          };
        };
        return { narrow: measure("narrow"), wide: measure("wide") };
      }),
      { width: 800, height: 600 },
    );

    expect(result.narrow.rootWidth).toBeGreaterThan(200);
    expect(result.wide.rootWidth).toBeGreaterThan(600);
    expect(result.narrow.rootOverflows).toBe(false);
    expect(result.wide.rootOverflows).toBe(false);
    expect(result.narrow.toggleRight).toBeLessThanOrEqual(result.narrow.rootRight + 1);
    expect(result.wide.toggleRight).toBeLessThanOrEqual(result.wide.rootRight + 1);
    expect(result.narrow.itemHeight).toBeGreaterThan(result.wide.itemHeight);
  });
});
