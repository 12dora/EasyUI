import { describe, expect, it } from "vitest";

import { ENTITY_PICKER_LABEL_CATALOG } from "../antd/entity-picker-labels";
import type { EntityPickerLabels } from "../antd/entity-picker";
import { UI_LOCALES, defaultLabelsOf, type BilingualLabels } from "../label-locale";
import { RICH_TEXT_LABEL_CATALOG } from "../rich-text/rich-text-labels";
import type { RichMarkdownEditorLabels } from "../rich-text/types";
import type { AppShellLabels } from "../shell/AppShell";
import { APP_SHELL_LABEL_CATALOG } from "../shell/app-shell-labels";
import type { AttachmentFieldLabels } from "./attachment-field";
import { ATTACHMENT_FIELD_LABEL_CATALOG } from "./attachment-field-labels";
import type { ChartCardLabels } from "./chart-card";
import { CHART_CARD_LABEL_CATALOG } from "./chart-card-labels";
import type { ConfirmActionLabels } from "./confirm-action";
import { CONFIRM_ACTION_LABEL_CATALOG } from "./confirm-action-labels";
import type { DataAsOfLabels } from "./data-as-of-format";
import { DATA_AS_OF_LABEL_CATALOG } from "./data-as-of-labels";
import type { DateCalendarLabels } from "./date-calendar";
import { DATE_CALENDAR_LABEL_CATALOG } from "./date-calendar-labels";
import type { PeriodPickerLabels } from "./period-picker";
import { PERIOD_PICKER_LABEL_CATALOG } from "./period-picker-labels";

// 类型层守门: 每份目录都必须满足对应组件的 labels 类型。
const CATALOGS = [
  DATE_CALENDAR_LABEL_CATALOG satisfies BilingualLabels<DateCalendarLabels>,
  PERIOD_PICKER_LABEL_CATALOG satisfies BilingualLabels<PeriodPickerLabels>,
  ATTACHMENT_FIELD_LABEL_CATALOG satisfies BilingualLabels<AttachmentFieldLabels>,
  CHART_CARD_LABEL_CATALOG satisfies BilingualLabels<ChartCardLabels>,
  CONFIRM_ACTION_LABEL_CATALOG satisfies BilingualLabels<ConfirmActionLabels>,
  DATA_AS_OF_LABEL_CATALOG satisfies BilingualLabels<DataAsOfLabels>,
  ENTITY_PICKER_LABEL_CATALOG satisfies BilingualLabels<EntityPickerLabels>,
  APP_SHELL_LABEL_CATALOG satisfies BilingualLabels<AppShellLabels>,
  RICH_TEXT_LABEL_CATALOG satisfies BilingualLabels<RichMarkdownEditorLabels>,
] as const satisfies readonly BilingualLabels<object>[];

/** 叶子路径 → 叶子类型("string" / "function")。数组按下标展开。 */
function leaves(value: unknown, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      for (const [path, kind] of leaves(child, prefix ? `${prefix}.${key}` : key)) out.set(path, kind);
    }
    return out;
  }
  out.set(prefix, typeof value);
  if (typeof value === "string") expect(value.trim().length, prefix).toBeGreaterThan(0);
  return out;
}

describe("primitive label catalogs", () => {
  it("catalog names are unique", () => {
    const names = CATALOGS.map((catalog) => catalog.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(CATALOGS.map((catalog) => [catalog.name, catalog] as const))("%s: zh-CN / en key parity, non-empty strings", (_name, catalog) => {
    const zh = leaves(catalog["zh-CN"]);
    const en = leaves(catalog.en);
    expect(zh.size).toBeGreaterThan(0);
    expect([...en.entries()]).toEqual([...zh.entries()]);
    for (const kind of zh.values()) expect(["string", "function"]).toContain(kind);
  });
});

describe("function-valued leaves render in both languages", () => {
  it("date calendar titles", () => {
    const zh = DATE_CALENDAR_LABEL_CATALOG["zh-CN"];
    const en = DATE_CALENDAR_LABEL_CATALOG.en;
    expect(zh.monthTitle(2026, 10)).toBe("2026年10月");
    expect(en.monthTitle(2026, 10)).toBe("Oct 2026");
    expect(zh.weekTitle("2026-10-12", "2026-10-18")).toBe("10月12日 – 18日");
    expect(zh.weekTitle("2026-09-28", "2026-10-04")).toBe("9月28日 – 10月4日");
    expect(en.weekTitle("2026-10-12", "2026-10-18")).toBe("Oct 12 – 18");
    expect(en.weekTitle("2026-09-28", "2026-10-04")).toBe("Sep 28 – Oct 4");
    expect(zh.dayLabel("2026-10-18")).toBe("10月18日 星期日");
    expect(en.dayLabel("2026-10-18")).toBe("Sunday, October 18");
    expect(zh.weekdays).toHaveLength(7);
    expect(en.weekdays).toHaveLength(7);
  });

  it("period picker week format", () => {
    const args = ["2026-W42", "2026-10-12", "2026-10-18"] as const;
    expect(PERIOD_PICKER_LABEL_CATALOG["zh-CN"].formatWeek(...args)).toBe("2026 第42周 · 10/12–10/18");
    expect(PERIOD_PICKER_LABEL_CATALOG.en.formatWeek(...args)).toBe("2026 W42 · 10/12–10/18");
  });

  it("attachment limits", () => {
    for (const locale of UI_LOCALES) {
      const labels = ATTACHMENT_FIELD_LABEL_CATALOG[locale];
      expect(labels.tooLarge("10 MB")).toContain("10 MB");
      expect(labels.tooMany(5)).toContain("5");
    }
  });

  it("data as of", () => {
    const zh = defaultLabelsOf(DATA_AS_OF_LABEL_CATALOG, "zh-CN");
    const en = defaultLabelsOf(DATA_AS_OF_LABEL_CATALOG, "en-US");
    expect(zh.at("10:30")).toBe("数据截至 10:30");
    expect(en.at("10:30")).toBe("Data as of 10:30");
    expect(zh.closedThrough?.("9")).toBe("已月结至 9 月");
    expect(en.closedThrough?.("9")).toBe("Books closed through September");
  });
});
