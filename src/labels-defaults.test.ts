import { describe, expect, it } from "vitest";

import { DIALOG_LABEL_CATALOG } from "./primitives/dialog-labels";
import { TOASTER_LABEL_CATALOG } from "./primitives/toaster-labels";
import { ACTION_MENU_LABEL_CATALOG } from "./primitives/action-menu-labels";
import { LIST_ROW_ACTIONS_LABEL_CATALOG } from "./primitives/list-row-actions-labels";
import { SHELL_SESSION_LABEL_CATALOG } from "./enterprise/shell-session/session-labels";
import { SHELL_UNAVAILABLE_LABEL_CATALOG } from "./enterprise/shell-unavailable-labels";
import { ADDRESS_PICKER_LABEL_CATALOG } from "./antd/address-picker-labels";
import { ENTITY_PICKER_LABEL_CATALOG } from "./antd/entity-picker-labels";
import { LIST_PAGINATION_LABEL_CATALOG } from "./antd/list-pagination-labels";
import { DEMO_ROLE_SWITCH_LABEL_CATALOG } from "./demo/demo-role-switch-labels";
import { DINGTALK_H5_LABEL_CATALOG } from "./dingtalk/labels";
import { PUBLIC_ZONE_LABEL_CATALOG } from "./public-zone/labels";
import { ERROR_MESSAGE_LABEL_CATALOG } from "./errors/error-message-labels";
import { APP_ERROR_PAGE_LABEL_CATALOG } from "./errors/app-error-page-labels";
import { createEnterpriseLabelCatalog } from "./enterprise/label-catalog";
import { APPEARANCE_THEME_LABEL_CATALOG } from "./enterprise/appearance/appearance-theme-labels";
import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./enterprise-local-accounts/local-accounts-labels";
import { ENTERPRISE_USAGE_LABEL_CATALOG } from "./enterprise-usage/usage-labels";
import { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./enterprise-calendar/calendar-labels";
import { AI_ASSISTANT_LABEL_CATALOG } from "./ai-assistant/ai-labels";
import { AI_SETTINGS_LABEL_CATALOG } from "./ai-assistant/ai-settings-labels";
import { UI_LOCALES, defaultLabelsOf, uiLocaleOf, type BilingualLabels } from "./label-locale";
import { PERMISSION_LABEL_CATALOG } from "./permission/permission-labels";
import { ATTACHMENT_FIELD_LABEL_CATALOG } from "./primitives/attachment-field-labels";
import { FIELD_LABEL_CATALOG } from "./primitives/field-labels";
import { FORM_SECTION_LABEL_CATALOG } from "./primitives/form-grid-section-labels";
import { CHART_CARD_LABEL_CATALOG } from "./primitives/chart-card-labels";
import { COMPOSITION_BAR_LABEL_CATALOG } from "./charts/composition-bar-labels";
import { COUNT_SEGMENT_BAR_LABEL_CATALOG } from "./charts/count-segment-bar-labels";
import { HEATMAP_LABEL_CATALOG } from "./charts/heatmap-labels";
import { CHART_LABEL_CATALOG } from "./charts/chart-labels";
import { COPY_BUTTON_LABEL_CATALOG } from "./primitives/copy-button-labels";
import { PROTECTED_IMAGE_LABEL_CATALOG } from "./upload/protected-image-labels";
import { FILTER_BAR_LABEL_CATALOG } from "./primitives/filter-bar-labels";
import { SEARCH_INPUT_LABEL_CATALOG } from "./primitives/search-input-labels";
import { SLIDE_OVER_LABEL_CATALOG } from "./primitives/slide-over-labels";
import { STEPPER_LABEL_CATALOG } from "./primitives/stepper-labels";
import { TAB_LIST_LABEL_CATALOG } from "./primitives/tab-list-labels";
import { CONFIRM_ACTION_LABEL_CATALOG } from "./primitives/confirm-action-labels";
import { DATA_AS_OF_LABEL_CATALOG } from "./primitives/data-as-of-labels";
import { DATE_CALENDAR_LABEL_CATALOG } from "./primitives/date-calendar-labels";
import { DELTA_LABEL_CATALOG } from "./primitives/delta-labels";
import { METRIC_VALUE_LABEL_CATALOG } from "./primitives/metric-value-labels";
import { SOURCE_LINE_LABEL_CATALOG } from "./primitives/source-line-labels";
import { TIMELINE_LABEL_CATALOG } from "./primitives/timeline-labels";
import { UNSAVED_CHANGES_LABEL_CATALOG } from "./primitives/unsaved-changes-labels";
import { PERIOD_PICKER_LABEL_CATALOG } from "./primitives/period-picker-labels";
import { STAR_RATING_LABEL_CATALOG } from "./primitives/star-rating-labels";
import { DIFF_ROWS_LABEL_CATALOG } from "./primitives/diff-rows-labels";
import { REPEATABLE_ROWS_LABEL_CATALOG } from "./primitives/repeatable-rows-labels";
import { REMOVABLE_PILL_LABEL_CATALOG } from "./primitives/removable-pill-labels";
import { PENDING_LABEL_LABEL_CATALOG } from "./primitives/pending-label-labels";
import { TEMPLATE_LABEL_CATALOG } from "./templates/template-labels";
import { CHOICE_LIST_LABEL_CATALOG } from "./primitives/choice-list-labels";
import { FIELD_CHECKBOX_GROUP_LABEL_CATALOG, FIELD_FILE_PICKER_LABEL_CATALOG } from "./antd/field-adapters-check-labels";
import { DESIGNER_WORKSPACE_LABEL_CATALOG } from "./primitives/designer-labels";
import { DOWNLOAD_LINK_LABEL_CATALOG, EXPORT_CHOOSER_LABEL_CATALOG } from "./export-ui/export-labels";
import { SORTABLE_LABEL_CATALOG } from "./sortable/sortable-labels";
import { FILE_BROWSER_LABEL_CATALOG } from "./file-browser/file-browser-labels";
import { SPLITTER_LABEL_CATALOG } from "./antd/splitter-labels";
import { SECURITY_PART_LABEL_CATALOG } from "./enterprise/security-part-states";
import { SAVED_FILTER_BAR_LABEL_CATALOG } from "./primitives/saved-filters-labels";
import { DESIGNER_ISSUE_LABEL_CATALOG } from "./primitives/designer-labels";
import { VIEWPORT_PANEL_LABEL_CATALOG } from "./primitives/viewport-panel-labels";
import { RICH_TEXT_LABEL_CATALOG } from "./rich-text/rich-text-labels";
import { APP_SHELL_LABEL_CATALOG } from "./shell/app-shell-labels";
import { PRINT_LABEL_CATALOG } from "./print/print-labels";
import { FRESHNESS_BADGE_LABEL_CATALOG } from "./primitives/freshness-badge-labels";
import { PDF_PREVIEW_LABEL_CATALOG } from "./pdf/pdf-preview-labels";
import { DOCUMENT_READER_LABEL_CATALOG } from "./reader/document-reader-labels";
import { FACET_PANEL_LABEL_CATALOG } from "./search/facet-panel-labels";
import { QUERY_INPUT_LABEL_CATALOG } from "./search/query-input-labels";
import { SEARCH_HISTORY_LABEL_CATALOG } from "./search/search-history-labels";
import { FORM_SLIDE_OVER_LABEL_CATALOG } from "./antd/form-slide-over-labels";
import { REMOTE_SCREEN_LABEL_CATALOG } from "./primitives/remote-screen-labels";
import { VERSION_HISTORY_LABEL_CATALOG } from "./primitives/version-history-drawer-labels";
import { PROGRESS_LIST_LABEL_CATALOG } from "./primitives/progress-list-labels";
import { TREE_PICKER_LABEL_CATALOG } from "./antd/tree-picker-labels";
import { BOTTOM_TAB_BAR_LABEL_CATALOG } from "./compact/bottom-tab-bar-labels";
import { DATE_RANGE_LABEL_CATALOG, TABLE_CARDS_LABEL_CATALOG, TABLE_LABEL_CATALOG } from "./table/table-labels";
import { APP_ACCESS_LABEL_CATALOG } from "./enterprise/app-access-labels";
import { BACK_TO_TOP_LABEL_CATALOG } from "./antd/float-action-labels";
import { BREADCRUMB_LABEL_CATALOG } from "./antd/misc-widget-labels";
import { CAROUSEL_LABEL_CATALOG } from "./antd/misc-widget-labels";
import { COLUMN_SETTINGS_LABEL_CATALOG } from "./table/column-settings-labels";
import { EDITABLE_TABLE_LABEL_CATALOG } from "./table/editable-table-labels";
import { INLINE_EDIT_CELL_LABEL_CATALOG } from "./table/inline-edit-cell-labels";
import { ENTITY_COLUMN_LABEL_CATALOG } from "./table/entity-column-labels";
import { SEARCH_SUGGEST_LABEL_CATALOG } from "./table/search-suggest-labels";
import { FIELD_AUTO_COMPLETE_LABEL_CATALOG } from "./antd/field-adapter-autocomplete-labels";
import { FIELD_COLOR_PICKER_LABEL_CATALOG } from "./antd/field-adapters-more-labels";
import { FIELD_TAG_INPUT_LABEL_CATALOG } from "./antd/field-adapters-more-labels";
import { FIELD_TIME_PICKER_LABEL_CATALOG } from "./antd/field-adapters-more-labels";
import { FIELD_TRANSFER_LABEL_CATALOG } from "./antd/field-adapter-transfer-labels";
import { FLOAT_ACTION_LABEL_CATALOG } from "./antd/float-action-labels";
import { FORM_FIELD_LABEL_CATALOG } from "./antd/form-validate-messages-labels";
import { GUIDE_TOUR_LABEL_CATALOG } from "./antd/float-action-labels";
import { HOTKEY_LABEL_CATALOG } from "./hotkeys/hotkeys-labels";
import { IMAGE_CROP_LABEL_CATALOG } from "./upload/image-crop-labels";
import { IMAGE_PREVIEW_LABEL_CATALOG } from "./upload/image-preview-labels";
import { LOAD_MORE_LABEL_CATALOG } from "./primitives/load-more-labels";
import { QR_CODE_LABEL_CATALOG } from "./antd/misc-widget-labels";
import { SCHEDULE_CALENDAR_LABEL_CATALOG } from "./primitives/schedule-calendar-labels";
import { SECTION_NAV_LABEL_CATALOG } from "./primitives/section-nav-labels";
import { STEPS_FORM_LABEL_CATALOG } from "./antd/steps-form-labels";
import { WATERMARK_DECODER_LABEL_CATALOG } from "./watermark/decoder/watermark-decoder-labels";
import { WATERMARK_SETTINGS_LABEL_CATALOG } from "./watermark/settings/watermark-settings-labels";
import { EASY_WATERMARK_LABEL_CATALOG } from "./watermark/watermark-labels";
import { SAVE_BAR_LABEL_CATALOG } from "./primitives/save-bar-labels";
import { RECORD_NAVIGATOR_LABEL_CATALOG } from "./primitives/record-navigator-labels";
import { TOGGLE_GRID_LABEL_CATALOG } from "./primitives/toggle-grid-labels";
import { CANVAS_ZOOM_LABEL_CATALOG } from "./primitives/canvas-zoom-labels";
import { PERSON_TAG_LABEL_CATALOG } from "./primitives/person-tag-labels";
import { FLOW_TREE_LABEL_CATALOG } from "./flow-tree/flow-tree-labels";

/**
 * 库内全部默认文案目录:新增带文案的组件必须登记在这里,zh-CN / en 键一致、字符串非空。
 * 宿主的中英文案键检查(easyui-check-message-keys)因此不必再为库默认值开白名单。
 */
const BRAND = { appName: "App", appDescription: "Description" };

function enterpriseCatalog(): BilingualLabels<object> {
  return {
    name: "enterprise",
    "zh-CN": createEnterpriseLabelCatalog("zh-CN", BRAND),
    en: createEnterpriseLabelCatalog("en", BRAND),
  };
}

const CATALOGS: readonly BilingualLabels<object>[] = [
  ADDRESS_PICKER_LABEL_CATALOG,
  APP_ACCESS_LABEL_CATALOG,
  BACK_TO_TOP_LABEL_CATALOG,
  BREADCRUMB_LABEL_CATALOG,
  CAROUSEL_LABEL_CATALOG,
  COLUMN_SETTINGS_LABEL_CATALOG,
  EDITABLE_TABLE_LABEL_CATALOG,
  INLINE_EDIT_CELL_LABEL_CATALOG,
  FIELD_AUTO_COMPLETE_LABEL_CATALOG,
  FIELD_COLOR_PICKER_LABEL_CATALOG,
  FIELD_TAG_INPUT_LABEL_CATALOG,
  FIELD_TIME_PICKER_LABEL_CATALOG,
  FIELD_TRANSFER_LABEL_CATALOG,
  FLOAT_ACTION_LABEL_CATALOG,
  FORM_FIELD_LABEL_CATALOG,
  GUIDE_TOUR_LABEL_CATALOG,
  HOTKEY_LABEL_CATALOG,
  IMAGE_CROP_LABEL_CATALOG,
  IMAGE_PREVIEW_LABEL_CATALOG,
  LOAD_MORE_LABEL_CATALOG,
  QR_CODE_LABEL_CATALOG,
  SCHEDULE_CALENDAR_LABEL_CATALOG,
  SECTION_NAV_LABEL_CATALOG,
  STEPS_FORM_LABEL_CATALOG,
  WATERMARK_DECODER_LABEL_CATALOG,
  WATERMARK_SETTINGS_LABEL_CATALOG,
  EASY_WATERMARK_LABEL_CATALOG,
  SAVE_BAR_LABEL_CATALOG,
  RECORD_NAVIGATOR_LABEL_CATALOG,
  TOGGLE_GRID_LABEL_CATALOG,
  FRESHNESS_BADGE_LABEL_CATALOG,
  PDF_PREVIEW_LABEL_CATALOG,
  DOCUMENT_READER_LABEL_CATALOG,
  FACET_PANEL_LABEL_CATALOG,
  QUERY_INPUT_LABEL_CATALOG,
  SEARCH_HISTORY_LABEL_CATALOG,
  FORM_SLIDE_OVER_LABEL_CATALOG,
  REMOTE_SCREEN_LABEL_CATALOG,
  VERSION_HISTORY_LABEL_CATALOG,
  PROGRESS_LIST_LABEL_CATALOG,
  TREE_PICKER_LABEL_CATALOG,
  ACTION_MENU_LABEL_CATALOG,
  LIST_ROW_ACTIONS_LABEL_CATALOG,
  APPEARANCE_THEME_LABEL_CATALOG,
  ATTACHMENT_FIELD_LABEL_CATALOG,
  FIELD_LABEL_CATALOG,
  APP_SHELL_LABEL_CATALOG,
  BOTTOM_TAB_BAR_LABEL_CATALOG,
  CHART_CARD_LABEL_CATALOG,
  CHART_LABEL_CATALOG,
  COMPOSITION_BAR_LABEL_CATALOG,
  COUNT_SEGMENT_BAR_LABEL_CATALOG,
  HEATMAP_LABEL_CATALOG,
  CONFIRM_ACTION_LABEL_CATALOG,
  COPY_BUTTON_LABEL_CATALOG,
  DATA_AS_OF_LABEL_CATALOG,
  DATE_CALENDAR_LABEL_CATALOG,
  DATE_RANGE_LABEL_CATALOG,
  DELTA_LABEL_CATALOG,
  METRIC_VALUE_LABEL_CATALOG,
  SOURCE_LINE_LABEL_CATALOG,
  DEMO_ROLE_SWITCH_LABEL_CATALOG,
  DINGTALK_H5_LABEL_CATALOG,
  PUBLIC_ZONE_LABEL_CATALOG,
  DIALOG_LABEL_CATALOG,
  ENTITY_COLUMN_LABEL_CATALOG,
  SEARCH_SUGGEST_LABEL_CATALOG,
  ENTITY_PICKER_LABEL_CATALOG,
  LIST_PAGINATION_LABEL_CATALOG,
  ERROR_MESSAGE_LABEL_CATALOG,
  APP_ERROR_PAGE_LABEL_CATALOG,
  LOCAL_ACCOUNTS_LABEL_CATALOG,
  ENTERPRISE_USAGE_LABEL_CATALOG,
  ENTERPRISE_CALENDAR_LABEL_CATALOG,
  AI_ASSISTANT_LABEL_CATALOG,
  AI_SETTINGS_LABEL_CATALOG,
  PERMISSION_LABEL_CATALOG,
  PRINT_LABEL_CATALOG,
  RICH_TEXT_LABEL_CATALOG,
  SHELL_SESSION_LABEL_CATALOG,
  SHELL_UNAVAILABLE_LABEL_CATALOG,
  FILTER_BAR_LABEL_CATALOG,
  SEARCH_INPUT_LABEL_CATALOG,
  SLIDE_OVER_LABEL_CATALOG,
  STEPPER_LABEL_CATALOG,
  TAB_LIST_LABEL_CATALOG,
  TABLE_CARDS_LABEL_CATALOG,
  TABLE_LABEL_CATALOG,
  TIMELINE_LABEL_CATALOG,
  TOASTER_LABEL_CATALOG,
  UNSAVED_CHANGES_LABEL_CATALOG,
  PERIOD_PICKER_LABEL_CATALOG,
  STAR_RATING_LABEL_CATALOG,
  DIFF_ROWS_LABEL_CATALOG,
  REPEATABLE_ROWS_LABEL_CATALOG,
  REMOVABLE_PILL_LABEL_CATALOG,
  PENDING_LABEL_LABEL_CATALOG,
  TEMPLATE_LABEL_CATALOG,
  CHOICE_LIST_LABEL_CATALOG,
  FORM_SECTION_LABEL_CATALOG,
  FIELD_CHECKBOX_GROUP_LABEL_CATALOG,
  FIELD_FILE_PICKER_LABEL_CATALOG,
  DESIGNER_WORKSPACE_LABEL_CATALOG,
  EXPORT_CHOOSER_LABEL_CATALOG,
  DOWNLOAD_LINK_LABEL_CATALOG,
  SORTABLE_LABEL_CATALOG,
  FILE_BROWSER_LABEL_CATALOG,
  SPLITTER_LABEL_CATALOG,
  SECURITY_PART_LABEL_CATALOG,
  SAVED_FILTER_BAR_LABEL_CATALOG,
  DESIGNER_ISSUE_LABEL_CATALOG,
  VIEWPORT_PANEL_LABEL_CATALOG,
  PROTECTED_IMAGE_LABEL_CATALOG,
  CANVAS_ZOOM_LABEL_CATALOG,
  PERSON_TAG_LABEL_CATALOG,
  FLOW_TREE_LABEL_CATALOG,
  enterpriseCatalog(),
];

/** 语言切换项按惯例用该语言自己的名称(「中文」/ English),不算英文目录混入中文。 */
const ENDONYM_KEY = /(^|\.)localeTabs\.zh-CN$/;

/** 中文目录里半角标点不得贴着汉字(两侧都查);只认全角「：，（）；？！」。 */
const HALF_WIDTH_NEAR_CJK = /[\u4e00-\u9fff][:,();?!]|[:,();?!][\u4e00-\u9fff]/;

/** 叶子取文案:函数叶子用占位实参调用,模板里的标点同样受检。 */
function textOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "function") {
    const result: unknown = (value as (...args: unknown[]) => unknown)("x", "x", "x");
    return typeof result === "string" ? result : null;
  }
  return null;
}

/** 叶子路径 → 值;函数是叶子(带参数的文案)。 */
function leaves(value: unknown, prefix = "", out = new Map<string, unknown>()): Map<string, unknown> {
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) leaves(child, prefix ? `${prefix}.${key}` : key, out);
    return out;
  }
  out.set(prefix, value);
  return out;
}

describe("默认文案目录", () => {
  it("名称唯一", () => {
    const names = CATALOGS.map((catalog) => catalog.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(CATALOGS.map((catalog) => [catalog.name, catalog] as const))("%s:中英键一致且文案非空", (_name, catalog) => {
    const zh = leaves(catalog["zh-CN"]);
    const en = leaves(catalog.en);
    expect(zh.size).toBeGreaterThan(0);
    expect([...en.keys()].sort()).toEqual([...zh.keys()].sort());
    for (const locale of UI_LOCALES) {
      for (const [key, value] of leaves(catalog[locale])) {
        expect(["string", "function"], `${locale}.${key}`).toContain(typeof value);
        if (typeof value === "string") expect(value.trim(), `${locale}.${key}`).not.toBe("");
      }
    }
  });

  it.each(CATALOGS.map((catalog) => [catalog.name, catalog] as const))("%s:英文目录不含中文", (_name, catalog) => {
    for (const [key, value] of leaves(catalog.en)) {
      if (ENDONYM_KEY.test(key)) continue;
      if (typeof value === "string") expect(value, `en.${key}`).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it.each(CATALOGS.map((catalog) => [catalog.name, catalog] as const))("%s:中文目录用全角标点", (_name, catalog) => {
    for (const [key, value] of leaves(catalog["zh-CN"])) {
      const text = textOf(value);
      if (text !== null) expect(text, `zh-CN.${key}`).not.toMatch(HALF_WIDTH_NEAR_CJK);
    }
  });

  it("按语言取默认值", () => {
    expect(uiLocaleOf("en-US")).toBe("en");
    expect(uiLocaleOf("zh-TW")).toBe("zh-CN");
    expect(uiLocaleOf(undefined)).toBe("zh-CN");
    expect(defaultLabelsOf(PERMISSION_LABEL_CATALOG, "en")).toBe(PERMISSION_LABEL_CATALOG.en);
  });
});
