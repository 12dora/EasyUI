"use client";

/**
 * 换步焦点:换步后焦点不能留在被隐藏的面板里(回车隐式提交)或已卸载的按钮上(第一步没有「上一步」)而掉到 body。
 *
 * 换步(首屏除外)后,在所有子组件的 effect 之后:
 * - 焦点已在新面板里(本步错误汇总刚聚焦了标题)→ 不动;
 * - 新面板有错误汇总(服务端报错跳步、宿主异步更新受控 `current` 时汇总当时还在隐藏面板里没聚焦成)→ 聚焦汇总标题;
 * - 否则聚焦面板本身(`tabIndex=-1`,读屏播报「组,步骤标题」)。
 */

import { useEffect, useRef, type RefObject } from "react";

const SUMMARY_TITLE = "[data-part='form-error-summary'] [data-part='title']";

export function useStepChangeFocus(rootRef: RefObject<HTMLElement | null>, activeKey: string): void {
  const previous = useRef(activeKey);
  useEffect(() => {
    if (previous.current === activeKey) return;
    previous.current = activeKey;
    const panels = rootRef.current?.querySelectorAll<HTMLElement>("[data-part='steps-form-step']") ?? [];
    const panel = Array.from(panels).find((element) => element.dataset.step === activeKey);
    if (!panel || panel.contains(document.activeElement)) return;
    const target = panel.querySelector<HTMLElement>(SUMMARY_TITLE) ?? panel;
    target.focus();
  }, [rootRef, activeKey]);
}
