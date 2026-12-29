// @vitest-environment happy-dom
/**
 * 用户风险(0.70):宿主页面「被截掉一半」—— 表单页 / 设置页整页限宽居中,右半屏空白;或页头满宽、表单栏限宽,
 * 白底带阴影的吸底提交栏停在半屏处(如新建应用页、设置页)。`page-width` 必须报出这几种,
 * 又不能对占满工作区的正常页、写了理由的窄档、卡片里的吸底条误报。
 * happy-dom 不做布局:`data-rect="左,上,宽,高"` 喂几何,`data-scroll="scrollWidth,clientWidth"` 给 `main` 的内容宽;
 * 工作区 `main` 0–1200、左右内边距 24 → 内容盒 24–1176。
 */
import { describe, expect, it, vi } from "vitest";

import { auditPageWidthInPage, collectAlignmentViolations, PAGE_WIDTH_MIN_VIEWPORT_PX, type AuditPage } from "./index.mjs";
import { mount, rules, runSerialized, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const MAIN_STYLE = '{"paddingLeft":"24px","paddingRight":"24px"}';
const main = (inner: string) => `<main class="easy-workspace" data-style='${MAIN_STYLE}' data-rect="0,0,1200,900" data-scroll="1200,1200">${inner}</main>`;
const header = (left = 24, width = 1152) => `<div data-part="page-header" data-rect="${left},0,${width},48"></div>`;
const bar = (left: number, width: number, attrs = 'data-part="form-footer" data-placement="page"') => `<div ${attrs} data-rect="${left},800,${width},56"></div>`;

describe("page-width · 顶层盒占满工作区", () => {
  it("passes a full-width template with its header and footer bar on the workspace edges", () => {
    mount(main(`<div data-template="form" data-rect="24,0,1152,900">${header()}${bar(24, 1152)}</div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("flags a page capped and centred (old FormPageTemplate md / SettingsPageTemplate 64rem), reporting only the innermost capped box", () => {
    mount(main(`<div data-rect="24,0,1152,900"><div data-template="settings" data-rect="88,0,1024,900">${header(88, 1024)}</div></div>`));
    const violations = auditPageWidthInPage();
    expect(rules(violations)).toEqual(["page-width"]);
    expect(violations[0]?.delta).toBe(64);
    expect(violations[0]?.detail).toContain("cap the content block, not the page");
  });

  it("accepts a width=full template that bleeds into the main padding (wider, not capped)", () => {
    mount(main(`<div data-template="detail" data-width="full" data-rect="8,0,1184,900">${header(24, 1152)}</div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("falls back to the template root when the page has no header; skips pages with neither", () => {
    mount(main('<div data-template="list" data-rect="24,0,900,900"></div>'));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
    mount(main('<div data-rect="400,300,400,200"><p data-rect="400,300,400,20">无权限</p></div>'));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("ignores display:contents wrappers, fixed layers and a trailing page footer", () => {
    mount(
      main(
        `<div data-style='{"position":"fixed"}' data-rect="0,0,300,300"></div><div data-template="form" data-rect="24,0,1152,900"><div data-rect="0,0,0,0">${header()}</div></div><footer data-rect="300,880,600,20"></footer>`,
      ),
    );
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("honours data-align-ignore and data-width-reason on an ancestor", () => {
    mount(main(`<div data-align-ignore="page-width" data-rect="88,0,1024,900">${header(88, 1024)}</div>`));
    expect(auditPageWidthInPage()).toEqual([]);
    mount(main(`<div data-template="form" data-page-width="narrow" data-width-reason="单列短表单" data-rect="312,0,576,900">${header(312, 576)}</div>`));
    expect(auditPageWidthInPage()).toEqual([]);
    mount(main(`<div data-template="form" data-page-width="narrow" data-width-reason="  " data-rect="312,0,576,900">${header(312, 576)}</div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
  });
});

describe("page-width · 显式窄档", () => {
  it("flags constrain=body (header full, form column narrow) without narrowReason, once", () => {
    mount(main(`<div data-template="form" data-page-width="narrow" data-rect="24,0,1152,900">${header()}<div data-part="template-form-column" data-rect="24,64,960,700"></div>${bar(24, 1152)}</div>`));
    const violations = auditPageWidthInPage();
    expect(rules(violations)).toEqual(["page-width"]);
    expect(violations[0]?.detail).toContain("narrowReason");
  });

  it("does not report a narrow page twice when the root itself is capped", () => {
    mount(main(`<div data-template="form" data-page-width="narrow" data-rect="312,0,576,900">${header(312, 576)}${bar(312, 576)}</div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
  });
});

describe("page-width · 页级吸底条与页头同宽", () => {
  it("flags a FormFooter / SaveBar that stops before the workspace edge (the 'button side cut' bar)", () => {
    mount(main(`<div data-template="form" data-rect="24,0,1152,900">${header()}${bar(24, 960)}</div>`));
    const violations = auditPageWidthInPage();
    expect(rules(violations)).toEqual(["page-width"]);
    expect(violations[0]?.delta).toBe(192);
    expect(violations[0]?.detail).toContain("sticky bar");
    mount(main(`<div data-template="settings" data-rect="24,0,1152,900">${header()}${bar(304, 872, 'data-part="save-bar" data-placement="page"')}</div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
  });

  it("skips card-placed bars, bars inside a card or an overlay, and exempted bars", () => {
    mount(
      main(
        `<div data-template="form" data-rect="24,0,1152,900">${header()}${bar(40, 500, 'data-part="form-footer" data-placement="card"')}${bar(40, 500, 'data-part="save-bar" data-placement="card"')}<div data-part="card" data-rect="24,100,1152,400">${bar(40, 560)}</div><div role="dialog" data-rect="400,100,400,400">${bar(400, 400)}</div><div data-align-ignore="page-width" data-rect="24,0,500,10">${bar(24, 500)}</div></div>`,
      ),
    );
    expect(auditPageWidthInPage()).toEqual([]);
  });
});

describe("page-width · 卡片 / 分区盒铺满页宽", () => {
  const card = (left: number, top: number, width: number, attrs = 'data-part="card"') => `<div ${attrs} data-rect="${left},${top},${width},200"></div>`;

  it("flags stacked cards that stop at 64rem while the header spans the workspace (library settings body, old 64rem column)", () => {
    mount(main(`<div data-template="settings" data-rect="24,0,1152,900">${header()}<div data-part="enterprise-settings-body" data-rect="24,64,1024,600">${card(24, 64, 1024)}${card(24, 280, 1024, 'data-part="form-section"')}</div></div>`));
    const violations = auditPageWidthInPage();
    expect(rules(violations)).toEqual(["page-width", "page-width"]);
    expect(violations[0]?.delta).toBe(128);
    expect(violations[0]?.detail).toContain("cap long text, not the box");
  });

  it("passes full-width cards and does not count nested cards", () => {
    mount(main(`<div data-template="settings" data-rect="24,0,1152,900">${header()}<div data-part="card" data-rect="24,64,1152,400">${card(40, 80, 300)}</div></div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("skips multi-column layouts: a side column beside, a heading beside, a multi-track grid's lone last card", () => {
    mount(main(`<div data-template="detail" data-rect="24,0,1152,900">${header()}<div data-rect="24,64,1152,600"><div data-rect="24,64,800,600">${card(24, 64, 800)}</div><aside data-rect="840,64,336,600">${card(840, 64, 336)}</aside></div></div>`));
    expect(auditPageWidthInPage()).toEqual([]);
    mount(main(`<div data-template="settings" data-rect="24,0,1152,900">${header()}<div data-rect="24,64,1152,300"><div data-rect="24,64,360,100"></div>${card(400, 64, 700)}</div></div>`));
    expect(auditPageWidthInPage()).toEqual([]);
    mount(main(`<div data-template="list" data-rect="24,0,1152,900">${header()}<div data-style='{"display":"grid","gridTemplateColumns":"568px 568px"}' data-rect="24,64,1152,420">${card(24, 64, 568)}${card(608, 64, 568)}${card(24, 280, 568)}</div></div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("honours data-align-ignore on the card", () => {
    mount(main(`<div data-template="form" data-rect="24,0,1152,900">${header()}${card(24, 64, 600, 'data-part="card" data-align-ignore="page-width"')}</div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });
});

describe("page-width · 边界条件", () => {
  const card = (left: number, top: number, width: number) => `<div data-part="card" data-rect="${left},${top},${width},200"></div>`;

  it("split-pane page whose header sits in one pane is not 'capped'", () => {
    mount(main(`<div data-rect="24,0,1152,900"><div data-rect="24,0,360,900"><div data-part="list" data-rect="24,0,360,900"></div></div><div data-rect="400,0,776,900">${header(400, 776)}</div></div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("a top banner as main's first child does not make the page skipped", () => {
    mount(main(`<div data-part="banner" data-rect="24,0,1152,40"></div><div data-template="settings" data-rect="88,48,1024,900">${header(88, 1024)}</div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
    mount(main(`<div data-part="banner" data-rect="24,0,1152,40"></div><div data-template="settings" data-rect="24,48,1152,900">${header()}</div>`));
    expect(auditPageWidthInPage()).toEqual([]);
  });

  it("cards inside an already-reported narrow column / capped box are not reported again", () => {
    mount(main(`<div data-template="form" data-page-width="narrow" data-rect="24,0,1152,900">${header()}<div data-part="template-form-column" data-rect="24,64,768,700">${card(24, 64, 768)}</div></div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
    mount(main(`<div data-template="settings" data-rect="88,0,1024,900">${header(88, 1024)}${card(88, 64, 600)}</div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width"]);
  });

  it("an odd last card alone on a wrapped flex row is not a false positive", () => {
    mount(main(`<div data-template="list" data-rect="24,0,1152,900">${header()}<div data-style='{"display":"flex","flexWrap":"wrap"}' data-rect="24,64,1152,420">${card(24, 64, 568)}${card(608, 64, 568)}${card(24, 280, 568)}</div></div>`));
    expect(auditPageWidthInPage()).toEqual([]);
    // 不换行的竖排卡片仍报
    mount(main(`<div data-template="list" data-rect="24,0,1152,900">${header()}<div data-style='{"display":"flex","flexWrap":"wrap"}' data-rect="24,64,1152,420">${card(24, 64, 568)}${card(24, 280, 568)}</div></div>`));
    expect(rules(auditPageWidthInPage())).toEqual(["page-width", "page-width"]);
  });
});

describe("page-width wiring", () => {
  const pageAt = (width: number, evaluated: string[]): AuditPage => ({
    evaluate: async (fn, arg) => {
      evaluated.push((fn as { name: string }).name);
      return runSerialized(fn, arg);
    },
    waitForFunction: async () => undefined,
    goto: async () => undefined,
    locator: () => {
      throw new Error("unused");
    },
    viewportSize: () => ({ width, height: 900 }),
    clock: { setFixedTime: async () => undefined },
  });

  it("runs in both profiles from 1024 up, not below; `pageWidth` overrides", async () => {
    vi.restoreAllMocks();
    expect(PAGE_WIDTH_MIN_VIEWPORT_PX).toBe(1024);
    for (const audits of ["full", "core"] as const) {
      const wide: string[] = [];
      await collectAlignmentViolations(pageAt(1024, wide), { audits });
      expect(wide).toContain("auditPageWidthInPage");
    }
    const narrow: string[] = [];
    await collectAlignmentViolations(pageAt(1023, narrow), { audits: "core" });
    expect(narrow).not.toContain("auditPageWidthInPage");
    const forced: string[] = [];
    await collectAlignmentViolations(pageAt(720, forced), { audits: "core", pageWidth: true });
    expect(forced).toContain("auditPageWidthInPage");
  });
});
