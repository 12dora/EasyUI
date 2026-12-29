import type { DatePickerProps } from "antd";
import enUS from "antd/locale/en_US";
import dayjs from "dayjs";

type PickerLocale = NonNullable<DatePickerProps["locale"]>;

/** 与 rc-picker `parseLocale` 一致:antd 语言码 → dayjs 语言名。 */
function dayjsLocaleName(antdLocale: string): string {
  const mapped: Record<string, string> = { en_US: "en", en_GB: "en-gb", zh_CN: "zh-cn", zh_TW: "zh-tw", zh_HK: "zh-hk" };
  return mapped[antdLocale] ?? antdLocale.split("_")[0]!;
}

/**
 * 注册当前 dayjs 语言的 ISO 副本(周一起、含 1 月 4 日的周为第 1 周),返回其名称。
 * 只新增一个语言名,不改动宿主的全局 dayjs 语言。
 */
function registerIsoLocale(base: string): string {
  const name = `${base}-easy-iso`;
  if (!dayjs.Ls[name]) {
    const source = dayjs.Ls[base] ?? dayjs.Ls.en!;
    dayjs.locale({ ...source, name, weekStart: 1, yearStart: 4 } as ILocale, undefined, true);
  }
  return name;
}

/** 以宿主 ConfigProvider 的 DatePicker 语言为底,换成周一起的 ISO 语言,行与高亮始终是 ISO 周。 */
export function isoPickerLocale(contextLocale: PickerLocale | undefined): PickerLocale {
  const base = contextLocale ?? (enUS.DatePicker as PickerLocale);
  return { ...base, lang: { ...base.lang, locale: registerIsoLocale(dayjsLocaleName(base.lang.locale)) } };
}
