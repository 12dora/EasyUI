// @vitest-environment happy-dom
/**
 * 用户风险:选择框已选值 / 占位、输入框 / 日期框 / 数字框的值或占位被省略号截掉(验收时才发现)照样绿;
 * 或者巡检对引擎收窄格子里认可的省略、多选标签溢出、选择框内部的搜索框误报。
 * happy-dom 不做布局:`data-rect` / `data-style` 喂几何,`data-scroll="scrollWidth,clientWidth"` 喂溢出;canvas 量字按每字 8px。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { auditControlTextTruncationInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();
beforeEach(() => {
  const ctx = { font: "", measureText: (text: string) => ({ width: text.length * 8 }) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
});

const PADDED = `data-style='{"paddingLeft":"11px","paddingRight":"11px","borderLeftWidth":"1px","borderRightWidth":"1px"}'`;
/** 带标签的字段;`attrs` 落在字段根上(如 `data-form-span-shrunk`)。 */
const field = (label: string, control: string, attrs = "") =>
  `<div data-part="field" ${attrs} data-rect="0,0,200,64"><div data-part="field-label" data-rect="0,0,200,20"><label>${label}</label></div>${control}</div>`;
/** 引擎收窄过的格子,放在列宽 `track` px 的栅格里(格子宽 200)。 */
const shrunkIn = (track: number, label: string, control: string) =>
  `<div data-form-grid-body data-style='{"gridTemplateColumns":"${track}px ${track}px"}'>${field(label, control, "data-form-span-shrunk")}</div>`;
const select = (inner: string, cls = "ant-select-single") => `<div class="ant-select ${cls}" data-rect="0,24,200,32">${inner}</div>`;
const value = (scroll: number, client = 170) =>
  `<div class="ant-select-content ant-select-content-has-value" data-rect="12,24,170,32" data-scroll="${scroll},${client}">上海某某国际贸易有限公司<input data-rect="12,24,170,32" /></div>`;
const placeholder = (scroll: number) =>
  `<div class="ant-select-content" data-rect="12,24,170,32"><span class="ant-select-placeholder" data-rect="12,24,170,20" data-scroll="${scroll},170">请选择客户</span><input data-rect="12,24,170,32" /></div>`;
/** 文字输入:盒宽 200,内容宽 176(= 22 字)。 */
const input = (attrs: string) => `<input ${attrs} ${PADDED} data-rect="0,24,200,32" />`;

describe("control-text-truncated: select", () => {
  it("flags a cut selected value and a cut placeholder, naming the field and both widths", () => {
    mount(field("客户", select(value(240))));
    const violations = auditControlTextTruncationInPage();
    expect(rules(violations)).toEqual(["control-text-truncated"]);
    expect(violations[0]?.detail).toBe('"客户" value "上海某某国际贸易有限公司" needs 240px, has 170px');
    expect(violations[0]?.delta).toBe(70);
    mount(field("客户", select(placeholder(200))));
    expect(auditControlTextTruncationInPage()[0]?.detail).toContain('placeholder "请选择客户"');
  });

  it("passes text that fits (≤ 1px over) and the option-styled value layer is measured instead of the content", () => {
    mount(field("客户", select(value(171))));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    const styled = `<div class="ant-select-content ant-select-content-has-value" data-rect="12,24,170,32" data-scroll="400,170"><div class="ant-select-content-value" data-rect="12,24,170,20" data-scroll="160,170">短</div></div>`;
    mount(field("客户", select(styled)));
    expect(auditControlTextTruncationInPage()).toEqual([]);
  });

  it("exempts values in engine-shrunk cells but still checks their placeholder; skips multi-select tags and customize selects", () => {
    mount(shrunkIn(200, "客户", select(value(240))));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    // 标记在、实测却仍宽于一条轨道(收窄类没生效):已选值照量。
    mount(shrunkIn(100, "客户", select(value(240))));
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
    mount(shrunkIn(200, "客户", select(placeholder(200))));
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
    mount(field("标签", select(value(240), "ant-select-multiple")));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(field("客户", select(value(240), "ant-select-single ant-select-customize")));
    expect(auditControlTextTruncationInPage()).toEqual([]);
  });
});

describe("control-text-truncated: inputs", () => {
  it("flags a text input / picker / number value or placeholder wider than the content box", () => {
    mount(field("统一社会信用代码", input('value="91000000000000000000000X"')));
    const violations = auditControlTextTruncationInPage();
    expect(rules(violations)).toEqual(["control-text-truncated"]);
    expect(violations[0]?.detail).toBe('"统一社会信用代码" value "91000000000000000000000X" needs 192px, has 176px');
    mount(field("备注", input('placeholder="请输入不超过两百字的内部备注说明文字以便审批人了解"')));
    expect(auditControlTextTruncationInPage()[0]?.detail).toContain("placeholder");
    mount(field("日期", `<div class="ant-picker" data-rect="0,24,120,32"><div class="ant-picker-input"><input placeholder="请选择开始日期" data-rect="12,24,40,20" /></div></div>`));
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
    mount(field("金额", `<div class="ant-input-number" data-rect="0,24,90,32"><input value="12345678.90" data-rect="12,24,66,20" /></div>`));
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
  });

  it("names unlabelled toolbar controls by aria-label and still measures inline table editors", () => {
    mount(`<div role="toolbar" data-rect="0,0,400,40"><input aria-label="搜索订单" placeholder="按订单号、客户名称、联系人或收货地址搜索全部订单" ${PADDED} data-rect="0,0,200,32" /></div>`);
    expect(auditControlTextTruncationInPage()[0]?.detail).toContain('"搜索订单"');
    mount(`<table><tbody><tr><td data-rect="0,0,100,40"><input value="一二三四五六七八九十一二三" data-rect="4,4,92,32" /></td></tr></tbody></table>`);
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
  });

  it("passes fitting text and skips shrunk-cell values, select search inputs, passwords, hidden inputs and data-align-ignore", () => {
    mount(field("编号", input('value="A-001"')));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(shrunkIn(200, "统一社会信用代码", input('value="91000000000000000000000X"')));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(shrunkIn(200, "统一社会信用代码", input('placeholder="请输入十八位统一社会信用代码或九位组织机构代码"')));
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
    mount(field("客户", select(`<input value="正在输入的一段很长很长很长的搜索关键字" data-rect="12,24,40,20" />`)));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(field("密码", `<input type="password" value="一二三四五六七八九十一二三四五六七八九十一二三四五" data-rect="0,24,100,32" />`));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(field("编号", `<input value="一二三四五六七八九十一二三四五六七八九十一二三四五" data-rect="0,0,0,0" />`));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(field("统一社会信用代码", input('value="91000000000000000000000X"'), 'data-align-ignore="control-text-truncated"'));
    expect(auditControlTextTruncationInPage()).toEqual([]);
  });
});

describe("control-text-truncated: buttons", () => {
  const button = (label: string, cls = "") => `<button class="${cls}" data-rect="150,24,40,32">${label}</button>`;
  const label = (scroll: number, style = "") => `<span data-part="button-label" ${style} data-rect="158,30,24,20" data-scroll="${scroll},24">查询</span>`;

  it("flags a button label squeezed by its neighbours; a label that fits passes", () => {
    mount(field("快递单号", `${input('value="SF1"')}${button(label(28))}`));
    const violations = auditControlTextTruncationInPage();
    expect(rules(violations)).toEqual(["control-text-truncated"]);
    expect(violations[0]?.detail).toContain('button "查询" needs 28px, has 24px');
    mount(field("快递单号", button(label(24))));
    expect(auditControlTextTruncationInPage()).toEqual([]);
  });

  it("exempts labels cut at their container cap and inline links", () => {
    mount(button(label(80, `data-style='{"maxWidth":"24px"}'`)));
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(button(label(80), "easy-inline-link"));
    expect(auditControlTextTruncationInPage()).toEqual([]);
  });
});
