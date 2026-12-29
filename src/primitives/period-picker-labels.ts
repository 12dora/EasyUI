/**
 * PeriodPicker 的双语默认文案(纯数据,只引类型,不拉 antd)。
 * 按 组件 `locale` → `UiLocaleProvider` → 中文 取值,`labels` 逐键覆盖。
 * 年 / 季 / 月 / 区间的输入框文字与占位用 antd 语言包;周用 `formatWeek`(ISO 周 + 起止日期)。
 */
import type { BilingualLabels } from "../label-locale";
import type { PeriodPickerLabels } from "./period-picker";

/** "2026-10-12" → "10/12"。 */
function slashDate(iso: string): string {
  return iso.slice(5).replace("-", "/");
}

/** "2026-W42" → { year: "2026", week: 42 }。 */
function weekOf(isoWeek: string): { year: string; week: number } {
  const [year = "", week = ""] = isoWeek.split("-W");
  return { year, week: Number(week) };
}

export const PERIOD_PICKER_LABEL_CATALOG: BilingualLabels<PeriodPickerLabels> = {
  name: "periodPicker",
  "zh-CN": {
    label: "统计周期",
    year: "年",
    quarter: "季",
    month: "月",
    week: "周",
    range: "区间",
    formatWeek: (isoWeek, start, end) => {
      const { year, week } = weekOf(isoWeek);
      return `${year} 第${week}周 · ${slashDate(start)}–${slashDate(end)}`;
    },
  },
  en: {
    label: "Period",
    year: "Year",
    quarter: "Quarter",
    month: "Month",
    week: "Week",
    range: "Range",
    formatWeek: (isoWeek, start, end) => {
      const { year, week } = weekOf(isoWeek);
      return `${year} W${week} · ${slashDate(start)}–${slashDate(end)}`;
    },
  },
};
