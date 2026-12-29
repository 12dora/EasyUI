// @vitest-environment happy-dom
/**
 * 用户风险:字段标签被截断(省略号吃掉文字)或把单位写进标签(「间隔（毫秒）」),巡检要么漏报,要么对库的正常标签误报
 * (读屏专用的「必填」被 1px 裁切不是截断)。几何夹具同 `testing-playwright.forms.behavior.test.ts`(假布局见 forms-test-support.ts)。
 */
import { describe, expect, it } from "vitest";

import { auditFieldLabelTruncationInPage, auditFieldLabelUnitsInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const label = (text: string, scroll = "", band = 'data-label-band="fixed"') =>
  `<div data-part="field" data-rect="0,0,104,80"><div data-part="field-label" ${band} data-rect="0,0,104,24">` +
  `<label data-style='{"overflowX":"hidden"}' ${scroll ? `data-scroll="${scroll}"` : ""} data-rect="0,0,104,20">${text}</label></div></div>`;

describe("field-label-truncated", () => {
  it("flags a clipped label and passes one that fits", () => {
    mount(label("一个很长很长很长的字段标签", "180,96"));
    const violations = auditFieldLabelTruncationInPage();
    expect(rules(violations)).toEqual(["field-label-truncated"]);
    expect(violations[0]?.delta).toBe(84);
    mount(label("名称", "40,96"));
    expect(auditFieldLabelTruncationInPage()).toEqual([]);
  });

  it("ignores overflow that is not clipped (touch hit-area pseudo-elements widen scrollWidth)", () => {
    mount(
      '<div data-part="field-label" data-label-band="fixed" data-scroll="160,104" data-rect="0,0,104,24">' +
        '<label data-style=\'{"overflowX":"hidden"}\' data-scroll="40,60" data-rect="0,0,60,20">名称</label><button class="easy-hit" data-rect="64,4,16,16"></button></div>',
    );
    expect(auditFieldLabelTruncationInPage()).toEqual([]);
  });

  it("ignores the sr-only label of hidden-label fields and inline elements (clientWidth 0)", () => {
    mount(label("隐藏标签", "180,1", 'data-label-band="hidden"'));
    expect(auditFieldLabelTruncationInPage()).toEqual([]);
    mount(label("行内标签", "180,0"));
    expect(auditFieldLabelTruncationInPage()).toEqual([]);
  });

  it("ignores sr-only text inside a label (the 1px clipped 「必填」), but still flags the label itself", () => {
    const srText = '<span data-style=\'{"overflowX":"hidden","position":"absolute"}\' data-scroll="26,1" data-rect="0,0,1,1"> 必填</span>';
    mount(label(`名称${srText}`, "40,96"));
    expect(auditFieldLabelTruncationInPage()).toEqual([]);
    mount(label(`一个很长很长很长的字段标签${srText}`, "180,96"));
    expect(rules(auditFieldLabelTruncationInPage())).toEqual(["field-label-truncated"]);
  });
});

describe("field-label-unit", () => {
  it.each(["单次请求最短间隔（毫秒）", "超时(s)", "保留天数（天）", "上限 (MB)", "完成率(%)", "完成率（％）", "占比（占总量%）", "每批条数（条）", "间隔(min)"])(
    "flags %s",
    (text) => {
      mount(label(text));
      expect(rules(auditFieldLabelUnitsInPage())).toEqual(["field-label-unit"]);
    },
  );

  it.each(["名称", "（毫秒）间隔", "页面(首页)", "联系人(选填)"])("passes %s", (text) => {
    mount(label(text));
    expect(auditFieldLabelUnitsInPage()).toEqual([]);
  });

  it("also reads ToggleGrid item names", () => {
    mount('<div data-part="toggle-grid-cell" data-rect="0,0,224,40"><label>抓取间隔（秒）</label><p>每个来源两次抓取之间(%)</p></div>');
    expect(rules(auditFieldLabelUnitsInPage())).toEqual(["field-label-unit"]);
  });
});
