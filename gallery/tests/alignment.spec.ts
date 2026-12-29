import { expect, test } from "@playwright/test";

import { GALLERY_PAGES } from "../src/registry";
import {
  ALIGNMENT_VIEWPORTS,
  PHONE_FIT_TOPBAR_ID,
  PHONE_MAX_WIDTH_PX,
  alignmentStorageSeed,
  alignmentViewportOptions,
  auditTopbarFitInPage,
  collectAlignmentViolations,
  expandFirstToggle,
  formatViolations,
  openStable,
  seedLocalStorage,
  settle,
} from "@easy-enterprise/ui/testing/playwright";

/** 手机视口下要先展开一项再量的陈列页(有树形 / 可展开卡片);其余页不点,避免无谓的交互。 */
const PHONE_EXPAND_PAGES: readonly string[] = ["data-table"];

/**
 * 中间宽度(core 视口)只巡检版式敏感页:控件行 / 字段 / 页头 / 指标行 / 列表表面 / 外壳(侧栏窄轨与钉住)/ 表格卡片切换。
 * 这些宽度的目的是抓「断点错位」,不是把全站再扫一遍;页面清单变动时,下面的守卫用例会核对 id 仍在注册表里。
 */
const CORE_PAGES: readonly string[] = [
  "alignment-audits",
  "badge",
  "button",
  "card",
  "client-table",
  "data-table",
  "data-table-columns",
  "enterprise-chrome",
  "fields",
  "filter-bar",
  "form",
  "list",
  "page-header",
  "plate-input",
  "segmented",
  "shell",
  "showcase",
  "stat",
  "status-badge",
  "tabs",
  "templates",
  "tile-grid",
  "url-field",
];

/**
 * 几何巡检矩阵(定义见库的 `ALIGNMENT_VIEWPORTS`):
 *
 * | 视口                         | 页面            | 审计                                                              |
 * | ---------------------------- | --------------- | ----------------------------------------------------------------- |
 * | desktop-1440 / mobile-390    | 全部陈列页      | full:卡片行 / 列表 / 分栏 / 横向滚动 / 展开箭头 + 控件 / 字段 / 徽标 / 指标卡 / 列表表面 / 页头间距 / 列缝 |
 * | desktop-1024(侧栏窄轨)      | CORE_PAGES      | core:新不变量 + 横向滚动                                           |
 * | desktop-1024-pinned(钉住侧栏)| CORE_PAGES      | core(localStorage `easyui.shell.sidebar={"narrow":false}`)         |
 * | tablet-720                   | CORE_PAGES      | core + 手机项(≤ 767)                                              |
 * | phone-600(触屏 hasTouch / isMobile)| CORE_PAGES | core + 手机项;粗指针下的字号 / 命中区版式                          |
 *
 * 手机项(overflow-x / topbar-overflow / card-child-indent)在宽度 ≤ 767 的视口跑,并在 PHONE_EXPAND_PAGES 里的页先展开第一个收起着的开关,
 * 让子卡片进入巡检。另有反例证明巡检本身有效:`#/card?break=footer` 的页脚不贴底必须报 card-row-footer;`#/filter-bar?break=controls`
 * 的筛选栏混用 24 / 32 控件必须报 control-height;`#/page-header?break=gap` 的页头在 gap 栈里又带外边距必须报 header-content-gap;
 * 390 的 `#/data-table` 把子卡片缩进压成 0,必须报 card-child-indent。0.34.0 的表单 / 页面规则各有一个反例:`#/alignment-audits?break=<规则名>`
 * (FORM_RULE_BREAKS),页面追加一个绕过机制的手写版式,巡检必须报出该规则。
 * 运行:`pnpm build && pnpm test --project=alignment`(在 gallery/ 下)。
 */

test.describe.configure({ mode: "parallel" });

for (const viewport of ALIGNMENT_VIEWPORTS) {
  const pages = viewport.audits === "full" ? GALLERY_PAGES : GALLERY_PAGES.filter((p) => CORE_PAGES.includes(p.id));
  test.describe(`alignment @ ${viewport.name}`, () => {
    test.use(alignmentViewportOptions(viewport));

    test.beforeEach(async ({ page }) => seedLocalStorage(page, alignmentStorageSeed(viewport)));

    for (const galleryPage of pages) {
      test(galleryPage.id, async ({ page }, testInfo) => {
        await openStable(page, galleryPage.id);
        if (viewport.width <= PHONE_MAX_WIDTH_PX && PHONE_EXPAND_PAGES.includes(galleryPage.id)) {
          // 必须真的点到一个收起着的开关:否则子卡片不在页上,card-child-indent 会空过。
          expect(await expandFirstToggle(page), `${galleryPage.id}: 没有可展开的卡片开关`).toBe(true);
          await settle(page);
        }
        const violations = await collectAlignmentViolations(page, { audits: viewport.audits });
        const report = formatViolations({ route: `#/${galleryPage.id}`, viewport: viewport.name }, violations);
        if (violations.length > 0) {
          await testInfo.attach("alignment-violations.json", {
            body: JSON.stringify({ page: galleryPage.id, viewport: viewport.name, violations }, null, 2),
            contentType: "application/json",
          });
        }
        expect(violations, report).toEqual([]);
      });
    }
  });
}

test.describe("alignment matrix guards", () => {
  test("core page list only names registered gallery pages", () => {
    const known = new Set(GALLERY_PAGES.map((p) => p.id));
    expect(CORE_PAGES.filter((id) => !known.has(id))).toEqual([]);
  });

  test.describe("pinned sidebar @ desktop-1024-pinned", () => {
    const pinned = ALIGNMENT_VIEWPORTS.find((v) => v.sidebar === "pinned");
    if (!pinned) throw new Error("ALIGNMENT_VIEWPORTS 里没有钉住侧栏的视口");
    test.use(alignmentViewportOptions(pinned));

    // 种子必须真的生效:窄档(768–1279)默认收起成窄轨,钉住后应是展开。
    test("seeded storage expands the narrow-tier sidebar", async ({ page }) => {
      await seedLocalStorage(page, alignmentStorageSeed(pinned));
      await openStable(page, "shell");
      await expect(page.locator('[data-test-id="shell-sidebar"]').first()).toHaveAttribute("data-sidebar-state", "expanded");
    });
  });
});

test.describe("alignment negative", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("card footer without mt-auto is caught", async ({ page }) => {
    await openStable(page, "card?break=footer");
    const violations = await collectAlignmentViolations(page);
    const footer = violations.filter((v) => v.rule === "card-row-footer");
    expect(footer.length, formatViolations({ route: "#/card?break=footer", viewport: "desktop-1440" }, violations)).toBeGreaterThan(0);
  });

  test("a filter bar mixing 24px and 32px controls is caught", async ({ page }) => {
    await openStable(page, "filter-bar?break=controls");
    const violations = await collectAlignmentViolations(page, { audits: "core" });
    const height = violations.filter((v) => v.rule === "control-height");
    expect(height.length, formatViolations({ route: "#/filter-bar?break=controls", viewport: "desktop-1440" }, violations)).toBeGreaterThan(0);
  });

  test("a tile that does not stretch with its row is caught (tile-grid-equal-height)", async ({ page }) => {
    await openStable(page, "tile-grid?break=height");
    const violations = await collectAlignmentViolations(page, { audits: "core" });
    const hits = violations.filter((v) => v.rule === "tile-grid-equal-height");
    expect(hits.length, formatViolations({ route: "#/tile-grid?break=height", viewport: "desktop-1440" }, violations)).toBeGreaterThan(0);
  });

  test("a page header with its own margin inside a gap stack is caught", async ({ page }) => {
    await openStable(page, "page-header?break=gap");
    const violations = await collectAlignmentViolations(page, { audits: "core" });
    const gap = violations.filter((v) => v.rule === "header-content-gap");
    expect(gap.length, formatViolations({ route: "#/page-header?break=gap", viewport: "desktop-1440" }, violations)).toBeGreaterThan(0);
  });
});

/** 0.34.0 表单 / 页面规则的反例:`#/alignment-audits?break=<规则名>`;反例区块之外(合规夹具)不得报同一规则。 */
const FORM_RULE_BREAKS: readonly string[] = [
  "form-grid-lines",
  "field-row-align",
  "repeatable-row-align",
  "section-title-redundant",
  "field-label-truncated",
  "field-label-unit",
  "field-start-control",
  "field-action-gap",
  "block-title-gap",
  "toggle-list-wide",
  "page-save-buttons",
  "card-in-card",
  "card-stack-gap",
  "page-width",
  "page-header-facts",
];

test.describe("alignment negative · 0.34 form and page rules", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const rule of FORM_RULE_BREAKS) {
    test(`${rule} is caught when the mechanism is bypassed`, async ({ page }) => {
      const route = `alignment-audits?break=${rule}`;
      await openStable(page, route);
      const violations = await collectAlignmentViolations(page, { audits: "core" });
      const hits = violations.filter((v) => v.rule === rule);
      expect(hits.length, formatViolations({ route: `#/${route}`, viewport: "desktop-1440" }, violations)).toBeGreaterThan(0);
    });
  }

  test("the fixture page without a break passes every 0.34 rule", async ({ page }) => {
    await openStable(page, "alignment-audits");
    const violations = await collectAlignmentViolations(page, { audits: "core" });
    const hits = violations.filter((v) => FORM_RULE_BREAKS.includes(v.rule));
    expect(hits, formatViolations({ route: "#/alignment-audits", viewport: "desktop-1440" }, hits)).toEqual([]);
  });
});

test.describe("alignment negative · url-truncated", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  // 原生地址框 + 同排按钮时，长回调地址被裁掉最后一段。
  test("a raw URL input clipped beside a button is caught; UrlText / UrlField on the same page are not", async ({ page }) => {
    await openStable(page, "url-field?break=url-truncated");
    const violations = await collectAlignmentViolations(page, { audits: "core" });
    const hits = violations.filter((v) => v.rule === "url-truncated");
    const route = { route: "#/url-field?break=url-truncated", viewport: "desktop-1440" };
    expect(hits.length, formatViolations(route, violations)).toBe(1);
    expect(hits[0]?.detail, formatViolations(route, hits)).toContain("交接通知地址");
  });
});

test.describe("alignment negative @ mobile-390", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("card children without indent are caught", async ({ page }) => {
    await openStable(page, "data-table");
    if (await expandFirstToggle(page)) await settle(page);
    // 不改陈列页:样式表里把 card-children 的缩进压成 0(!important 压过行内 paddingLeft)。
    await page.addStyleTag({ content: '[data-part="card-children"] { padding-left: 0 !important; }' });
    await settle(page);
    const violations = await collectAlignmentViolations(page);
    const indent = violations.filter((v) => v.rule === "card-child-indent");
    expect(indent.length, formatViolations({ route: "#/data-table (indent 0)", viewport: "mobile-390" }, violations)).toBeGreaterThan(0);
  });
});

test.describe("topbar fit @ mobile-390", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // 390px 视口下:logo + 短品牌名 + 紧凑身份切换 + 通知 + 头像同排时标题不被截断。
  test("short brand + compact switch + bell + avatar fit without shortTitle", async ({ page }) => {
    await openStable(page, "enterprise-chrome");
    const fixture = page.locator(`header[data-test-id="${PHONE_FIT_TOPBAR_ID}"]`);
    await fixture.scrollIntoViewIfNeeded();
    await settle(page);
    const violations = await page.evaluate(auditTopbarFitInPage, PHONE_FIT_TOPBAR_ID);
    expect(violations, formatViolations({ route: "#/enterprise-chrome (phone-fit topbar)", viewport: "mobile-390" }, violations)).toEqual([]);
  });
});

/**
 * 外壳 + 页脚里的全高阅读页(`#/pdf-preview` 的「外壳内全高阅读 · 页脚」):AppShell 页脚 → DetailPageTemplate fill → PdfPreview fill。
 * 用户风险:PDF 页签能把整页向下滚过页脚 —— `<main>` 或整个文档出现多余的滚动区。量:
 * - 外壳 `<main>` 的 scrollHeight ≈ clientHeight(不滚);PDF 外框下缘不越过页脚上缘,页脚下缘不越过 `<main>`;
 * - 文本层画完后,pdf.js 挂在 body 末尾的量字画布不占位(不把整个文档撑出一截)。
 */
test.describe("shell fill + footer @ desktop-1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("全高 PDF 页签:<main> 不滚动、PDF 不越过页脚,量字画布不撑高文档", async ({ page }) => {
    await openStable(page, "pdf-preview");
    const frame = page.locator('[data-test-id="pdf-shell-frame"]');
    await frame.scrollIntoViewIfNeeded();
    await page.locator('[data-test-id="pdf-shell-pdf-pages"]').waitFor();
    await page.locator('[data-test-id="pdf-shell-pdf"] .easy-pdf-text-layer span').first().waitFor({ state: "attached" });
    await settle(page);
    const m = await frame.evaluate((root) => {
      const pick = (id: string) => root.querySelector(`[data-test-id="${id}"]`) as HTMLElement;
      const main = pick("pdf-shell-main");
      const footer = pick("pdf-shell-footer").getBoundingClientRect();
      const pdf = pick("pdf-shell-pdf").getBoundingClientRect();
      const canvas = document.body.querySelector(":scope > canvas.hiddenCanvasElement");
      return {
        mainOverflow: main.scrollHeight - main.clientHeight,
        pdfOverFooter: pdf.bottom - footer.top,
        footerOverMain: footer.bottom - main.getBoundingClientRect().bottom,
        canvasHeight: canvas ? canvas.getBoundingClientRect().height : -1,
      };
    });
    expect(m.mainOverflow).toBeLessThanOrEqual(1);
    expect(m.pdfOverFooter).toBeLessThanOrEqual(0);
    expect(m.footerOverMain).toBeLessThanOrEqual(1);
    // -1 = 没找到画布(陈列站的假 TextLayer 照 pdf.js 挂一块),说明前置条件没成立。
    expect(m.canvasHeight).toBe(0);
  });
});
