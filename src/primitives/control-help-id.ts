import { useId } from "react";

/** 多个 id 拼成 aria-describedby;全空时不写属性。 */
export function joinIds(...ids: (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

/**
 * 勾选框 / 开关的说明正文 id:宿主给的 descriptionId 优先,否则 `${id ?? 自动 id}-${suffix}`;
 * 后缀与 Field 的 `${htmlFor}-help` 区分,控件放进 Field 也不撞 id。
 */
export function useHelpId(enabled: boolean, descriptionId: string | undefined, id: string | undefined, suffix: string): string | undefined {
  const autoId = useId();
  if (!enabled) return undefined;
  return descriptionId ?? `${id ?? autoId}-${suffix}`;
}
