/**
 * antd(rc-field-form)字段路径的共用小工具:`FormField` 与 `EditableTable` 共用,不依赖 React,
 * rc 的内部字段 `prefixName` 只在这里读一处(`src/antd/form-field-spike.behavior.test.tsx` 钉住)。
 */

export type FormNamePath = (string | number)[];

/** 字段名(单段或数组)→ 路径数组(拷贝,调用方可改)。 */
export function toNamePath(name: string | number | ReadonlyArray<string | number>): FormNamePath {
  return typeof name === "string" || typeof name === "number" ? [name] : [...name];
}

/**
 * 外层无名 `Form.Item` 渲染函数拿到的字段上下文:在 `Form.List` 内带本列表的绝对路径前缀,列表外为空数组。
 */
export function listPrefixOf(context: object): FormNamePath {
  const prefix = (context as { prefixName?: unknown }).prefixName;
  return Array.isArray(prefix) ? (prefix as FormNamePath) : [];
}
