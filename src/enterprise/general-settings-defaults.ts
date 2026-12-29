import { UI_LOCALES } from "../label-locale";
import type {
  EnterpriseGeneralSettingsDefaults,
  EnterpriseGeneralSettingsLocale,
  EnterpriseGeneralSettingsValue,
} from "./general-settings-surface";

// 通用设置「实际生效值」与「跟随默认」之间的换算:展示时空值补成宿主默认,保存时与默认相同的值折回空串。
export type TextFieldKey = "titleZh" | "titleEn" | "subtitleZh" | "subtitleEn" | "footerHtmlZh" | "footerHtmlEn";
export type LocaleFieldKind = "title" | "subtitle" | "footerHtml";

export const FIELD_KEYS: Record<EnterpriseGeneralSettingsLocale, Record<LocaleFieldKind, TextFieldKey>> = {
  "zh-CN": { title: "titleZh", subtitle: "subtitleZh", footerHtml: "footerHtmlZh" },
  en: { title: "titleEn", subtitle: "subtitleEn", footerHtml: "footerHtmlEn" },
};

export function defaultFor(
  defaults: EnterpriseGeneralSettingsDefaults | undefined,
  locale: EnterpriseGeneralSettingsLocale,
  kind: LocaleFieldKind,
): string {
  return defaults?.[locale]?.[kind] ?? "";
}

export function eachTextField(visit: (locale: EnterpriseGeneralSettingsLocale, kind: LocaleFieldKind, key: TextFieldKey) => void) {
  for (const locale of UI_LOCALES) {
    for (const kind of ["title", "subtitle", "footerHtml"] as const) visit(locale, kind, FIELD_KEYS[locale][kind]);
  }
}

/** 草稿显示生效值:存了就用存的,没存就用宿主默认值。 */
export function withEffectiveValues(
  value: EnterpriseGeneralSettingsValue,
  defaults: EnterpriseGeneralSettingsDefaults | undefined,
): EnterpriseGeneralSettingsValue {
  if (!defaults) return value;
  const next = { ...value };
  eachTextField((locale, kind, key) => {
    if (next[key] === "") next[key] = defaultFor(defaults, locale, kind);
  });
  return next;
}

/** 保存时与默认值相同(或为空)的字段折回 "",让它继续跟随宿主默认值。 */
export function foldDefaults(
  value: EnterpriseGeneralSettingsValue,
  defaults: EnterpriseGeneralSettingsDefaults | undefined,
): EnterpriseGeneralSettingsValue {
  if (!defaults) return value;
  const next = { ...value };
  eachTextField((locale, kind, key) => {
    const trimmed = next[key].trim();
    if (trimmed === "" || trimmed === defaultFor(defaults, locale, kind).trim()) next[key] = "";
  });
  return next;
}
