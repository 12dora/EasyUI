// @vitest-environment node
/**
 * 用户风险:统计卡放部门 / 客户名这类长文本值时,窄卡(手机两列网格约 160px)里文字被卡片
 * overflow-hidden 硬裁、没有省略号 —— happy-dom 不排版,这里用真实浏览器量一次。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { measureInBrowser } from "../browser-test-utils.mjs";
import { StatCard } from "./stat-card";

// 只放布局相关的几条 Tailwind 规则,足够复现 flex 收缩与省略。
const FIXTURE_CSS = [
  "*{box-sizing:border-box}body{margin:0}",
  ".flex{display:flex}.inline-flex{display:inline-flex}.flex-col{flex-direction:column}",
  '.overflow-hidden{overflow:hidden}[class~="p-[var(--ui-card-pad,16px)]"]{padding:1rem}.min-w-0{min-width:0}.max-w-full{max-width:100%}',
  ".whitespace-nowrap{white-space:nowrap}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".text-\\[16px\\]{font-size:16px}.leading-7{line-height:28px}",
].join("");

describe("StatCard 文本值窄卡省略", () => {
  it("160px 宽的卡里 40 字文本值不撑破卡片,以省略号结尾", async () => {
    const text = "华东区重点客户与渠道运营部".repeat(3) + "一";
    const markup = renderToStaticMarkup(
      <div id="box" style={{ width: 160 }}>
        <StatCard label="所属部门" value={text} valueVariant="text" testId="dept" />
      </div>,
    );
    const html = `<!doctype html><html><head><style>${FIXTURE_CSS}</style></head><body>${markup}</body></html>`;
    const result = await measureInBrowser(html, (page) => page.evaluate(() => {
      const card = document.querySelector<HTMLElement>("[data-test-id='dept']")!;
      const value = card.querySelector<HTMLElement>("[data-part='value']")!;
      const number = card.querySelector<HTMLElement>("[data-part='value-number']")!;
      return {
        cardOverflows: card.scrollWidth > card.clientWidth,
        valueOverflows: value.scrollWidth > value.clientWidth,
        numberWidth: number.getBoundingClientRect().width,
        cardWidth: card.getBoundingClientRect().width,
        textOverflow: getComputedStyle(number).textOverflow,
        truncated: number.scrollWidth > number.clientWidth,
      };
    }));

    expect(result.cardOverflows).toBe(false);
    expect(result.valueOverflows).toBe(false);
    expect(result.numberWidth).toBeLessThanOrEqual(result.cardWidth - 32);
    expect(result.textOverflow).toBe("ellipsis");
    expect(result.truncated).toBe(true);
  });
});
