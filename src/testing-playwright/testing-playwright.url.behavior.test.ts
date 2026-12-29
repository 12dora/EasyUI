// @vitest-environment happy-dom
/**
 * 用户风险:长回调地址在输入框 / 表格格子里被末尾省略,最后一段(handover / events)看不到,巡检照样绿;
 * 或者巡检把正确用法(UrlField 叠层、UrlText 中段省略)误报。happy-dom 不排版:`data-rect` / `data-style` / `data-scroll` 喂几何,canvas 每字 8px。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { auditControlTextTruncationInPage, auditUrlTruncationInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();
beforeEach(() => {
  const ctx = { font: "", measureText: (text: string) => ({ width: text.length * 8 }) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
});

const URL = "https://app.example.com/api/v1/webhooks/lifecycle/events";
const PADDED = `data-style='{"paddingLeft":"11px","paddingRight":"11px","borderLeftWidth":"1px","borderRightWidth":"1px"}'`;
const field = (label: string, control: string) =>
  `<div data-part="field" data-rect="0,0,300,64"><div data-part="field-label" data-rect="0,0,300,20"><label>${label}</label></div>${control}</div>`;
/** 盒宽 300,内容宽 276。 */
const input = (attrs: string) => `<input ${attrs} ${PADDED} data-rect="0,24,300,32" />`;

describe("url-truncated: inputs", () => {
  it("flags a clipped URL value (type=url or http(s):// text) with a UrlField hint; control-text-truncated no longer double-reports it", () => {
    mount(field("交接回调地址", input(`type="url" value="${URL}"`)));
    const violations = auditUrlTruncationInPage();
    expect(rules(violations)).toEqual(["url-truncated"]);
    expect(violations[0]?.detail).toContain('"交接回调地址" URL');
    expect(violations[0]?.detail).toContain("use UrlField");
    expect(auditControlTextTruncationInPage()).toEqual([]);
    mount(field("回调", input(`value="${URL}"`)));
    expect(rules(auditUrlTruncationInPage())).toEqual(["url-truncated"]);
  });

  it("passes short URLs, non-URL values (left to control-text-truncated) and inputs inside UrlField", () => {
    mount(field("回调", input('type="url" value="https://example.com/x"')));
    expect(auditUrlTruncationInPage()).toEqual([]);
    mount(field("编号", input('value="一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八"')));
    expect(auditUrlTruncationInPage()).toEqual([]);
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
    mount(field("回调", `<div data-part="url-field" data-rect="0,24,300,32"><div>${input(`type="url" value="${URL}"`)}</div></div>`));
    expect(auditUrlTruncationInPage()).toEqual([]);
    expect(auditControlTextTruncationInPage()).toEqual([]);
    // 空的 UrlField:占位照量(归 control-text-truncated)。
    mount(field("回调", `<div data-part="url-field" data-rect="0,24,300,32"><div>${input('type="text" placeholder="请填写交接回调地址(完整的 https 地址,含路径,不含空格与查询串)"')}</div></div>`));
    expect(rules(auditControlTextTruncationInPage())).toEqual(["control-text-truncated"]);
    expect(auditUrlTruncationInPage()).toEqual([]);
  });

  it("reports clipped URLs in engine-shrunk cells too (no shrunk-cell exemption for addresses)", () => {
    mount(`<div data-form-grid-body data-style='{"gridTemplateColumns":"300px 300px"}'>${field("回调", input(`value="${URL}"`)).replace('data-part="field"', 'data-part="field" data-form-span-shrunk')}</div>`);
    expect(rules(auditUrlTruncationInPage())).toEqual(["url-truncated"]);
  });
});

describe("url-truncated: text", () => {
  it("flags an end-ellipsised URL in TruncatedText / antd ellipsis cells, not other text", () => {
    mount(`<table><tbody><tr><td class="ant-table-cell ant-table-cell-ellipsis" data-rect="0,0,120,40" data-scroll="400,120">${URL}</td></tr></tbody></table>`);
    const violations = auditUrlTruncationInPage();
    expect(rules(violations)).toEqual(["url-truncated"]);
    expect(violations[0]?.detail).toContain("use UrlText");
    mount(`<span data-truncated="true" data-rect="0,0,120,20" data-scroll="400,120">很长很长的客户名称很长很长的客户名称</span>`);
    expect(auditUrlTruncationInPage()).toEqual([]);
    mount(`<span data-truncated="true" data-rect="0,0,120,20" data-scroll="120,120">${URL}</span>`);
    expect(auditUrlTruncationInPage()).toEqual([]);
  });

  it("passes UrlText that ellipsises inside its box; flags UrlText overflowing its container", () => {
    const urlText = (rect: string, scroll: string) =>
      `<div data-rect="0,0,200,20"><span data-part="url-text" data-rect="${rect}" data-scroll="${scroll}"><span data-part="url-text-value" data-truncated="true" data-rect="0,0,180,20" data-scroll="400,180">${URL}<span class="sr-only">${URL}</span></span></span></div>`;
    mount(urlText("0,0,200,20", "200,200"));
    expect(auditUrlTruncationInPage()).toEqual([]);
    mount(urlText("0,0,320,20", "320,320"));
    const violations = auditUrlTruncationInPage();
    expect(rules(violations)).toEqual(["url-truncated"]);
    expect(violations[0]?.detail).toContain(`UrlText "${URL}" overflows`);
  });
});

describe("url-truncated: UrlField display font (0.72.1)", () => {
  // 用户风险:叠层继承外层 16px / 24px,输入框是 14px / 22px,地址看起来大一号、聚焦时跳一下,巡检照样绿。
  const INPUT_STYLE = '{"fontSize":"14px","lineHeight":"22px","paddingLeft":"11px","paddingRight":"11px","borderLeftWidth":"1px","borderRightWidth":"1px"}';
  const urlField = (displayStyle: string, textRect = "12,29,200,22") =>
    field(
      "交接回调地址",
      `<div data-part="url-field" data-rect="0,24,300,32"><div data-rect="0,24,300,32"><input type="text" value="${URL}" data-style='${INPUT_STYLE}' data-rect="0,24,300,32" />` +
        `<span data-part="url-field-display" data-style='${displayStyle}' data-rect="0,24,300,32"><span data-rect="${textRect}">${URL}</span></span></div></div>`,
    );

  it("passes a display whose font and text box match its input", () => {
    mount(urlField('{"fontSize":"14px","lineHeight":"22px"}'));
    expect(auditUrlTruncationInPage()).toEqual([]);
  });

  it("flags a display inheriting a bigger font-size / line-height, or another font family", () => {
    mount(urlField('{"fontSize":"16px","lineHeight":"24px"}'));
    const violations = auditUrlTruncationInPage();
    expect(rules(violations)).toEqual(["url-truncated"]);
    expect(violations[0]?.detail).toContain("font-size 16px differs from its input (14px)");
    mount(urlField('{"fontSize":"14px","lineHeight":"24px"}'));
    expect(auditUrlTruncationInPage()[0]?.detail).toContain("line-height 24px");
    mount(urlField('{"fontSize":"14px","lineHeight":"22px","fontFamily":"serif"}'));
    expect(auditUrlTruncationInPage()[0]?.detail).toContain("font-family serif");
  });

  it("flags display text that starts or sits off the input text (it would move on focus)", () => {
    mount(urlField('{"fontSize":"14px","lineHeight":"22px"}', "16,29,200,22"));
    expect(auditUrlTruncationInPage()[0]?.detail).toContain("starts 4.0px off");
    mount(urlField('{"fontSize":"14px","lineHeight":"22px"}', "12,33,200,22"));
    expect(auditUrlTruncationInPage()[0]?.detail).toContain("off the input's centre line");
  });
});
