// @vitest-environment happy-dom
/**
 * 用户风险:详情页等纵向平铺的卡片 / 提示条贴在一起(0 间距)却没人发现,或对正常版式(卡片网格、横排、卡内分区、有栈间距)误报。
 * 几何夹具同 `testing-playwright.forms.behavior.test.ts`(假布局见 forms-test-support.ts);真实浏览器里的数值由陈列站巡检负责。
 */
import { describe, expect, it } from "vitest";

import { auditCardStackGapsInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const card = (top: number, height = 100, extra = "") => `<div data-part="card" data-rect="0,${top},400,${height}" ${extra}></div>`;
const parentOf = (style: string, inner: string, cls = "") =>
  `<div class="${cls}" data-style='${style}' data-rect="0,0,400,600">${inner}</div>`;
const COLUMN = '{"display":"flex","flexDirection":"column","rowGap":"12px"}';

describe("card stack gap", () => {
  it("flags cards glued together in a block parent and accepts the root gap", () => {
    mount(parentOf("{}", card(0) + card(100)));
    const violations = auditCardStackGapsInPage();
    expect(rules(violations)).toEqual(["card-stack-gap"]);
    expect(violations[0]?.delta).toBe(16);
    mount(parentOf("{}", card(0) + card(116)));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(parentOf("{}", card(0) + card(140)));
    expect(auditCardStackGapsInPage()).toEqual([]);
  });

  it("uses the parent's row gap in a column flex / grid, and falls back to the root gap when it has none", () => {
    mount(parentOf(COLUMN, card(0) + card(112)));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(parentOf(COLUMN, card(0) + card(100)));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
    mount(parentOf('{"display":"flex","flexDirection":"column"}', card(0) + card(100)));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
    mount(parentOf('{"display":"grid","rowGap":"12px"}', card(0) + card(112)));
    expect(auditCardStackGapsInPage()).toEqual([]);
  });

  it("expects the density gap of the margin stack ui-stack-lg", () => {
    const stack = (nextTop: number) => parentOf('{"--ui-gap-lg":"12px"}', card(0) + card(nextTop), "ui-stack-lg");
    mount(stack(112));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(stack(100));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
  });

});

describe("card stack gap · margin stacks", () => {
  it("follows the stack the parent really uses: other ui-stack tiers and the next box's own margin-top", () => {
    const spaced = (margin: number, nextTop: number) => parentOf("{}", card(0) + `<div data-part="card" data-style='{"marginTop":"${margin}px"}' data-rect="0,${nextTop},400,100"></div>`);
    mount(spaced(8, 108));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(spaced(16, 100));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
    const tier = (cls: string, token: string, nextTop: number) => parentOf(`{"${token}":"8px"}`, card(0) + card(nextTop), cls);
    mount(tier("ui-stack-sm", "--ui-gap-sm", 108));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(tier("ui-stack", "--ui-gap-md", 100));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
  });

  it("accepts Tailwind 4 space-y-* (margin-block-end on the preceding box) and its reverse form", () => {
    // space-y-2 → :where(& > :not(:last-child)) { margin-block-start: 0; margin-block-end: 8px }
    const spaceY = (gap: number) =>
      parentOf("{}", `<div data-part="card" data-style='{"marginTop":"0px","marginBottom":"8px"}' data-rect="0,0,400,100"></div>` + card(100 + gap), "space-y-2");
    mount(spaceY(8));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(spaceY(0));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
    // space-y-reverse + flex-col-reverse:源码里靠前的盒在视觉下方,间距在它的 margin-block-start 上
    const reversed = (gap: number) =>
      parentOf(
        '{"display":"flex","flexDirection":"column-reverse"}',
        `<div data-part="card" data-style='{"marginTop":"8px","marginBottom":"0px"}' data-rect="0,${100 + gap},400,100"></div>` + card(0),
        "space-y-2 space-y-reverse",
      );
    mount(reversed(8));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(reversed(0));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
  });

  it("does not treat unframed (data-surface=plain) sections as surfaces", () => {
    const plain = (top: number) => `<div data-part="card" data-surface="plain" data-rect="0,${top},400,100"></div>`;
    mount(parentOf("{}", plain(0) + plain(100)));
    expect(auditCardStackGapsInPage()).toEqual([]);
  });

  it("covers notices, empty states and wrappers that contain a card", () => {
    const notice = (top: number) =>
      `<div role="alert" data-rect="0,${top},400,40"><span data-part="notice-accent" data-style='{"position":"absolute"}' data-rect="0,${top},3,40"></span></div>`;
    mount(parentOf("{}", notice(0) + card(40)));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
    mount(parentOf("{}", `<div data-empty-state-kind="empty" data-rect="0,0,400,80"></div>` + card(80)));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
    mount(parentOf("{}", card(0) + `<section data-rect="0,100,400,100"><div data-part="card" data-rect="0,100,400,100"></div></section>`));
    expect(rules(auditCardStackGapsInPage())).toEqual(["card-stack-gap"]);
  });

  it("ignores card grids, rows, side-by-side items, non-surface siblings, inner sections of a card and ignored subtrees", () => {
    mount(parentOf('{"display":"grid","rowGap":"0px"}', card(0) + card(100), "").replace("<div class", '<div data-part="card-grid" class'));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(parentOf('{"display":"flex","flexDirection":"row"}', card(0) + card(100)));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(parentOf("{}", card(0) + `<div data-part="card" data-rect="200,0,200,100"></div>`));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(parentOf("{}", card(0) + `<table data-rect="0,100,400,100"></table>`));
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(`<div data-part="card" data-rect="0,0,400,300"><div data-rect="0,0,400,300">${card(0)}${card(100)}</div></div>`);
    expect(auditCardStackGapsInPage()).toEqual([]);
    mount(parentOf("{}", card(0) + card(100, 100, 'data-align-ignore="card-stack-gap"')));
    expect(auditCardStackGapsInPage()).toEqual([]);
  });
});
