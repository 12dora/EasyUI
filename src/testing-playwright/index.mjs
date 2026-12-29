/**
 * `@easy-enterprise/ui/testing/playwright` — 宿主 Playwright 巡检用的几何审计(对齐不变量 + 手机专属项)。
 * 陈列站的 alignment.spec 就是用这里的代码跑的;宿主只需自备登录与路由:
 *
 *   await seedLocalStorage(page, { "easyui.shell.sidebar": JSON.stringify({ narrow: false }) }); // 可选:在页面脚本之前播种 localStorage
 *   await openStable(page, "/app/orders", { readySelector: "[data-test-id=orders-page]", timeout: 120_000 }); // timeout 可选,默认 60 秒
 *   const violations = await collectAlignmentViolations(page);
 *   expect(violations, formatViolations({ route: "/app/orders", viewport: "desktop-1440" }, violations)).toEqual([]);
 *   const notes = await collectAlignmentNotes(page); // 人工复核提示,不判失败,打印或附进报告
 *
 * 视口矩阵见 `ALIGNMENT_VIEWPORTS`:`full`(1440 / 390)跑全部审计,`core`(1024 窄轨 / 1024 钉住侧栏 / 720 / 600 触屏)只跑几何类新不变量 + 横向滚动 + 手机项,
 * 宿主按同一份矩阵取 `alignmentViewportOptions` / `alignmentStorageSeed` 配上下文。
 *
 * 只依赖 `AuditPage` 结构类型,不 import `@playwright/test`;审计函数读组件的 `data-part` 词表。
 * 纯 ES 模块 + 手写 `index.d.mts`:Playwright 不转译 node_modules 里的 .ts,宿主装 tgz 后也要开箱可用。
 */
import {
  auditBadgesInPage,
  auditCardStackGapsInPage,
  auditGuttersInPage,
  auditHeaderGapsInPage,
  auditListFlushInsetsInPage,
  auditListSurfacesInPage,
  auditPageHeaderFactsInPage,
  auditStatCardsInPage,
} from "./audits-content.mjs";
import { auditButtonIconsInPage, auditControlRowsInPage, auditFieldLabelsInPage } from "./audits-controls.mjs";
import {
  auditFieldLabelTruncationInPage,
  auditFieldActionGapsInPage,
  auditFieldLabelUnitsInPage,
  auditFieldRowsInPage,
  auditFieldStartControlsInPage,
  auditFormGridLinesInPage,
  auditToggleListsInPage,
  installFormKit,
} from "./audits-forms.mjs";
import { auditBlockTitleGapsInPage, auditRepeatableRowAlignInPage, auditSectionTitleRedundantInPage } from "./audits-forms-rows.mjs";
import { auditFormLoneRowsInPage, installFormLayoutKit, noteFormMinSpanInPage, noteFormWideShortInPage } from "./audits-forms-layout.mjs";
import { auditControlTextTruncationInPage } from "./audits-control-text.mjs";
import { auditUrlTruncationInPage } from "./audits-url.mjs";
import { auditControlClippingInPage, auditControlTextVerticalInPage, auditFactGridGapsInPage, auditStatFootersInPage } from "./audits-clip.mjs";
import { auditTileGridsInPage } from "./audits-tiles.mjs";
import { auditTableCellControlsInPage, auditTableCellsInPage, auditTableHeadersInPage } from "./audits-table.mjs";
import { auditCardRowsInPage, auditHorizontalScrollInPage, auditListsInPage, auditSplitPanesInPage } from "./audits-layout.mjs";
import { auditCardNestingInPage, auditSaveButtonsInPage } from "./audits-page.mjs";
import { auditPageWidthInPage, installPageWidthChecks, installPageWidthKit, installPageWidthPages, PAGE_WIDTH_MIN_VIEWPORT_PX } from "./audits-page-width.mjs";
import {
  auditCardChildrenInPage,
  auditExpandIconsInPage,
  auditOverflowXInPage,
  auditTopbarBarsInPage,
  auditTopbarSlotsInPage,
  TOPBAR_BARS,
} from "./audits-phone.mjs";
import {
  ALIGNMENT_TOLERANCE_PX,
  CARD_CHILD_INDENT_PX,
  CARD_EXPAND_TOLERANCE_PX,
  PHONE_MAX_WIDTH_PX,
  installKit,
} from "./kit.mjs";
import { installControlKit } from "./kit-controls.mjs";
import { installTableKit } from "./kit-table.mjs";

export {
  ALIGNMENT_TOLERANCE_PX,
  ALIGNMENT_VIEWPORTS,
  alignmentStorageSeed,
  alignmentViewportOptions,
  CARD_CHILD_INDENT_PX,
  CARD_EXPAND_TOLERANCE_PX,
  DEFAULT_OPEN_TIMEOUT_MS,
  PHONE_MAX_WIDTH_PX,
  installKit,
  openStable,
  seedLocalStorage,
  settle,
} from "./kit.mjs";
export { installControlKit } from "./kit-controls.mjs";
export { installTableKit } from "./kit-table.mjs";
export { EASYFRAME_MOCK_PATHS, installEasyFrameMocks, MOCK_PAYLOAD_DIGITS, MOCK_WATERMARK_DEFAULTS } from "./platform-mocks.mjs";
export { auditCardRowsInPage, auditHorizontalScrollInPage, auditListsInPage, auditSplitPanesInPage } from "./audits-layout.mjs";
export { auditButtonIconsInPage, auditControlRowsInPage, auditFieldLabelsInPage } from "./audits-controls.mjs";
export {
  auditFieldLabelTruncationInPage,
  auditFieldActionGapsInPage,
  auditFieldLabelUnitsInPage,
  auditFieldRowsInPage,
  auditFieldStartControlsInPage,
  auditFormGridLinesInPage,
  auditToggleListsInPage,
  installFormKit,
} from "./audits-forms.mjs";
export { auditBlockTitleGapsInPage, auditRepeatableRowAlignInPage, auditSectionTitleRedundantInPage } from "./audits-forms-rows.mjs";
export { auditFormLoneRowsInPage, installFormLayoutKit, noteFormMinSpanInPage, noteFormWideShortInPage } from "./audits-forms-layout.mjs";
export { auditControlTextTruncationInPage } from "./audits-control-text.mjs";
export { auditUrlTruncationInPage } from "./audits-url.mjs";
export { auditControlClippingInPage, auditControlTextVerticalInPage, auditFactGridGapsInPage, auditStatFootersInPage } from "./audits-clip.mjs";
export { auditTileGridsInPage } from "./audits-tiles.mjs";
export { auditTableCellControlsInPage, auditTableCellsInPage, auditTableHeadersInPage } from "./audits-table.mjs";
export { auditCardNestingInPage, auditSaveButtonsInPage, auditSettingsWidthInPage } from "./audits-page.mjs";
export { auditPageWidthInPage, installPageWidthChecks, installPageWidthKit, installPageWidthPages, PAGE_WIDTH_MIN_VIEWPORT_PX } from "./audits-page-width.mjs";
export {
  auditBadgesInPage,
  auditCardStackGapsInPage,
  auditGuttersInPage,
  auditHeaderGapsInPage,
  auditListFlushInsetsInPage,
  auditListSurfacesInPage,
  auditPageHeaderFactsInPage,
  auditStatCardsInPage,
} from "./audits-content.mjs";
export {
  auditCardChildrenInPage,
  auditExpandIconsInPage,
  auditOverflowXInPage,
  auditTopbarBarsInPage,
  auditTopbarFitInPage,
  auditTopbarSlotsInPage,
  PHONE_FIT_TOPBAR_ID,
  TOPBAR_BARS,
} from "./audits-phone.mjs";

/**
 * 展开页面上第一个**收起着**的展开开关(已展开的再点会收起,反而没有子卡片可量);没有就什么都不做。
 * 返回是否点了,点了之后调用方再 `settle`。
 * @param {import("./index.d.mts").AuditPage} page
 * @returns {Promise<boolean>}
 */
export async function expandFirstToggle(page) {
  const toggle = page.locator('[data-part="expand-toggle"][aria-expanded="false"]:visible').first();
  if ((await toggle.count()) === 0) return false;
  await toggle.click();
  return true;
}

/** 页头到下方内容的默认期望间距:页面模板栈的 gap-4 / `spaced` 的下外边距,都是 16px。 */
const DEFAULT_HEADER_GAP_PX = 16;

function evaluateViolations(page, fn, arg) {
  return page.evaluate(fn, arg);
}

/** 旧不变量(卡片行 / 列表 / 分栏 / 展开箭头):只在 `full` 视口跑;横向滚动两档都跑,见 `collectAlignmentViolations`。 */
function legacyAudits(page) {
  return [
    evaluateViolations(page, auditCardRowsInPage),
    evaluateViolations(page, auditListsInPage),
    evaluateViolations(page, auditSplitPanesInPage),
    evaluateViolations(page, auditExpandIconsInPage, { cardTolerance: CARD_EXPAND_TOLERANCE_PX }),
  ];
}

/** 0.8.0 新增的几何不变量(控件 / 字段 / 徽标 / 指标卡 / 列表表面 / 页头间距 / 列缝 / 卡片栈间距;0.50 加指标卡页脚底边、要素格行距;0.87 加贴边列表内缩;0.104 加小块网格同行等高),两档视口都跑。 */
function invariantAudits(page, options) {
  return [
    evaluateViolations(page, auditControlRowsInPage, { rows: options.controlRows ?? [] }),
    evaluateViolations(page, auditFieldLabelsInPage),
    evaluateViolations(page, auditButtonIconsInPage),
    evaluateViolations(page, auditBadgesInPage),
    evaluateViolations(page, auditStatCardsInPage),
    evaluateViolations(page, auditListSurfacesInPage),
    evaluateViolations(page, auditListFlushInsetsInPage),
    evaluateViolations(page, auditHeaderGapsInPage, { fallback: options.headerGap ?? DEFAULT_HEADER_GAP_PX }),
    evaluateViolations(page, auditPageHeaderFactsInPage),
    evaluateViolations(page, auditGuttersInPage),
    evaluateViolations(page, auditCardStackGapsInPage),
    evaluateViolations(page, auditStatFootersInPage),
    evaluateViolations(page, auditFactGridGapsInPage),
    evaluateViolations(page, auditTileGridsInPage),
  ];
}

/**
 * 0.34.0 起的表单 / 页面不变量(列线(0.44 起等宽列)、单字段行与控件文字截断(0.45)、地址截断(0.72 `url-truncated`)、控件槽、明细行控件顶边与多余分组标题(0.39)、
 * 标签、标签在左的控件列、开关列表、整页保存、卡套卡;0.50 加控件被裁、控件文字垂直居中),两档视口都跑。
 * 0.70 起 `settings-width` 不再默认跑(与「页面占满工作区」相反,由 `page-width` 取代;函数仍导出,宿主要可自己组合)。
 */
function formAudits(page, options) {
  return [
    evaluateViolations(page, auditFormGridLinesInPage),
    evaluateViolations(page, auditFormLoneRowsInPage),
    evaluateViolations(page, auditControlTextTruncationInPage),
    evaluateViolations(page, auditUrlTruncationInPage),
    evaluateViolations(page, auditControlClippingInPage),
    evaluateViolations(page, auditControlTextVerticalInPage),
    evaluateViolations(page, auditFieldRowsInPage),
    evaluateViolations(page, auditRepeatableRowAlignInPage),
    evaluateViolations(page, auditSectionTitleRedundantInPage),
    evaluateViolations(page, auditFieldLabelTruncationInPage),
    evaluateViolations(page, auditFieldLabelUnitsInPage),
    evaluateViolations(page, auditFieldStartControlsInPage),
    evaluateViolations(page, auditFieldActionGapsInPage),
    evaluateViolations(page, auditBlockTitleGapsInPage),
    evaluateViolations(page, auditToggleListsInPage),
    evaluateViolations(page, auditSaveButtonsInPage),
    evaluateViolations(page, auditCardNestingInPage),
    evaluateViolations(page, auditTableHeadersInPage),
    evaluateViolations(page, auditTableCellsInPage),
    evaluateViolations(page, auditTableCellControlsInPage),
  ];
}

/** 0.70 `page-width`:页面占满工作区、显式窄档、页级吸底条与页头同宽;只在桌面视口(≥ 1024)跑,两档审计都跑。 */
function pageWidthAudits(page) {
  return [evaluateViolations(page, auditPageWidthInPage)];
}

/** 手机专属项(overflow-x / topbar-overflow / card-child-indent);非手机视口不跑。 */
function phoneAudits(page, cardIndent) {
  return [
    evaluateViolations(page, auditOverflowXInPage, { bars: TOPBAR_BARS }),
    evaluateViolations(page, auditTopbarBarsInPage, { bars: TOPBAR_BARS }),
    evaluateViolations(page, auditTopbarSlotsInPage, { bars: TOPBAR_BARS }),
    evaluateViolations(page, auditCardChildrenInPage, { indent: cardIndent }),
  ];
}

/**
 * 跑几何审计(装好度量工具后并行),返回违规清单;手机项默认按视口宽度判断(≤ 767),`page-width` 默认按视口宽度判断(≥ 1024)。
 * `options.audits`:`"full"`(默认)= 旧不变量 + 新不变量 + 横向滚动 + 展开箭头;`"core"` = 新不变量 + 横向滚动(中间宽度用,见 `ALIGNMENT_VIEWPORTS`)。
 * @param {import("./index.d.mts").AuditPage} page
 * @param {import("./index.d.mts").CollectOptions} [options]
 * @returns {Promise<import("./index.d.mts").AlignmentViolation[]>}
 */
export async function collectAlignmentViolations(page, options = {}) {
  await installKits(page);
  const { phone, pageWidth, full } = auditFlags(page, options);
  const groups = await Promise.all([
    ...(full ? legacyAudits(page) : []),
    evaluateViolations(page, auditHorizontalScrollInPage),
    ...invariantAudits(page, options),
    ...formAudits(page, options),
    ...(pageWidth ? pageWidthAudits(page) : []),
    ...(phone ? phoneAudits(page, options.cardIndent ?? CARD_CHILD_INDENT_PX) : []),
  ]);
  return groups.flat();
}

/** 按视口与选项决定跑哪些组:手机项(≤ 767)、`page-width`(≥ 1024)、旧不变量(`full`)。 */
function auditFlags(page, options) {
  const width = page.viewportSize()?.width ?? Number.POSITIVE_INFINITY;
  return {
    phone: options.phone ?? width <= PHONE_MAX_WIDTH_PX,
    pageWidth: options.pageWidth ?? width >= PAGE_WIDTH_MIN_VIEWPORT_PX,
    full: (options.audits ?? "full") === "full",
  };
}

/** 装好全部页内度量工具(对齐 / 控件 / 表单 / 表单版式 / 表格 / 页宽)。 */
async function installKits(page) {
  await page.evaluate(installKit, ALIGNMENT_TOLERANCE_PX);
  await page.evaluate(installControlKit);
  await page.evaluate(installFormKit);
  await page.evaluate(installFormLayoutKit);
  await page.evaluate(installTableKit);
  await page.evaluate(installPageWidthKit, ALIGNMENT_TOLERANCE_PX);
  await page.evaluate(installPageWidthPages);
  await page.evaluate(installPageWidthChecks);
}

/**
 * 跑人工复核提示(0.45,不判失败):`form-min-span`、`form-wide-short`。与 `collectAlignmentViolations` 同一套工具箱与豁免
 * (`data-align-ignore`),全部视口都跑(提示只量表单栅格,手机宽度自然没有);条目可直接 `JSON.stringify` 附进报告。
 * @param {import("./index.d.mts").AuditPage} page
 * @returns {Promise<import("./index.d.mts").AlignmentNote[]>}
 */
export async function collectAlignmentNotes(page) {
  await installKits(page);
  const groups = await Promise.all([evaluateViolations(page, noteFormMinSpanInPage), evaluateViolations(page, noteFormWideShortInPage)]);
  return groups.flat();
}

/**
 * @param {import("./index.d.mts").AlignmentContext} ctx
 * @param {import("./index.d.mts").AlignmentNote[]} notes
 * @returns {string}
 */
export function formatNotes(ctx, notes) {
  const who = ctx.role ? ` ${ctx.role}` : "";
  const head = `[${ctx.viewport}]${who} ${ctx.route}: ${notes.length} note(s)`;
  return [head, ...notes.map((n) => `  - ${n.rule} ${n.selector} ${n.detail}`)].join("\n");
}

/**
 * @param {import("./index.d.mts").AlignmentContext} ctx
 * @param {import("./index.d.mts").AlignmentViolation[]} violations
 * @returns {string}
 */
export function formatViolations(ctx, violations) {
  const who = ctx.role ? ` ${ctx.role}` : "";
  const head = `[${ctx.viewport}]${who} ${ctx.route}: ${violations.length} violation(s)`;
  const lines = violations.map((v) => `  - ${v.rule} ${v.selector} Δ=${v.delta.toFixed(1)}px ${v.detail}`);
  return [head, ...lines].join("\n");
}
