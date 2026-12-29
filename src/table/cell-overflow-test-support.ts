/**
 * 截断悬浮全文的测试夹具:委托监听按帧合并测量,指针移入后要等一帧才有 `title`。
 * 只给测试用,不进任何导出入口。
 */
import { act } from "react";

import { pointer } from "../primitives/hover-card-test-support";

export async function nextFrame(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

/** 指针移入单元格并等测量那一帧。 */
export async function hoverCell(cell: Element): Promise<void> {
  await pointer(cell, "pointerenter");
  await nextFrame();
}
