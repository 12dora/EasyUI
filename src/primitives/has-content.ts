import type { ReactNode } from "react";

/**
 * 插槽是否有可渲染内容:`null` / `undefined` / 布尔 / 空串不算,空数组 / 全是空节点的数组也不算。
 * 模板区域与 `FormLayout footer` 共用:`footer={canEdit && <Button/>}` 传 `false` 时不渲染空包裹层。
 */
export function hasContent(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some((child: ReactNode) => hasContent(child));
  return node !== null && node !== undefined && typeof node !== "boolean" && node !== "";
}
