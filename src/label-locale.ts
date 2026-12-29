/**
 * 组件默认文案的语言选择(纯数据, 服务端也可 import)。
 *
 * 库内带默认文案的组件一律同时提供 zh-CN 与 en 两份, 键完全一致;
 * `src/labels-defaults.test.ts` 枚举全部目录做键一致性守门。宿主仍可用 `labels` 逐键覆盖。
 */

export const UI_LOCALES = ["zh-CN", "en"] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

/** 英文语言标签(`en` / `en-US` …,不分大小写)。 */
export function isEnglishLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith("en");
}

/** `en`、`en-US` 等 → `en`; 其余(含未给)→ `zh-CN`。 */
export function uiLocaleOf(locale?: string | null): UiLocale {
  return locale && isEnglishLocale(locale) ? "en" : "zh-CN";
}

/** 中文语言标签(`zh` / `zh-CN` …,不分大小写):紧凑单位、万 / 亿、吨 / 万吨提示与中文日期写法只在中文用。 */
export function isChineseLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith("zh");
}

/** 一个组件的双语默认文案。`name` 只用于测试与排错。 */
export interface BilingualLabels<T extends object> {
  readonly name: string;
  readonly "zh-CN": T;
  readonly en: T;
}

/** 按语言取默认文案。 */
export function defaultLabelsOf<T extends object>(catalog: BilingualLabels<T>, locale?: string | null): T {
  return catalog[uiLocaleOf(locale)];
}

/** 宿主 `labels` 逐键覆盖缺省文案:值为 `undefined` 的键保留缺省,`""` 照常覆盖。 */
export function mergeLabels<T extends object>(defaults: T, overrides?: Partial<T> | null): T {
  if (!overrides) return defaults;
  const merged = { ...defaults };
  for (const key of Object.keys(overrides) as (keyof T)[]) {
    const value = overrides[key];
    if (value !== undefined) merged[key] = value as T[keyof T];
  }
  return merged;
}

/**
 * 组件默认文案语言的解析顺序: 组件自己的 `locale` 属性 → 应用级 `UiLocaleProvider`(`context`)
 * → 组件的历史缺省(`fallback`, 多数为 `zh-CN`)。
 */
export function resolveUiLocale(prop?: string | null, context?: UiLocale, fallback: UiLocale = "zh-CN"): UiLocale {
  if (prop) return uiLocaleOf(prop);
  return context ?? fallback;
}
