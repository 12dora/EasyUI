"use client";

import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

/** 被删胶囊的位置:行内可见区(`row`)或「+N」浮层(`panel`),`index` 为删除前在该区的序号。 */
export interface RemovalSlot {
  zone: "row" | "panel";
  index: number;
}

interface FocusRequest extends RemovalSlot {
  id: string;
}

/** 可聚焦的胶囊主体(保存中的临时胶囊 aria-busy、主体禁用,跳过;退场收起中的胶囊在 inert 容器里,同样跳过)。 */
const PILL_BODY = "[data-part='removable-pill']:not([aria-busy]) [data-part='removable-pill-body']";

function pillBodies(scope: ParentNode | null): HTMLElement[] {
  return scope ? Array.from(scope.querySelectorAll<HTMLElement>(PILL_BODY)).filter((body) => body.closest("[inert]") === null) : [];
}

/** 浮层渲染在 portal 里,经「+N」的 aria-controls 找到。 */
function panelOf(root: HTMLElement): HTMLElement | null {
  const id = root.querySelector("[data-part='saved-filter-more']")?.getAttribute("aria-controls");
  return id ? root.ownerDocument.getElementById(id) : null;
}

/** 同区下一枚(删除后补到原序号的那枚)→ 上一枚 → 条上的第一个动作。 */
function focusTarget(root: HTMLElement, slot: RemovalSlot): HTMLElement | null {
  const pills = pillBodies(slot.zone === "panel" ? panelOf(root) : root);
  return pills[slot.index] ?? pills[slot.index - 1] ?? root.querySelector<HTMLElement>("[data-part='saved-filter-action']");
}

/**
 * 删除胶囊后把焦点交给相邻项,不让焦点掉到 body:删除时记下位置,
 * 条目列表里确实没有该 id 之后(乐观隐藏已提交)在 layout 阶段聚焦。
 */
export function useRemovalFocus(rootRef: RefObject<HTMLElement | null>, items: readonly { id: string }[]) {
  const request = useRef<FocusRequest | null>(null);
  useLayoutEffect(() => {
    const pending = request.current;
    if (!pending || items.some((item) => item.id === pending.id)) return;
    request.current = null;
    if (rootRef.current) focusTarget(rootRef.current, pending)?.focus();
  }, [items, rootRef]);
  return useCallback((id: string, slot: RemovalSlot) => {
    request.current = { id, ...slot };
  }, []);
}
