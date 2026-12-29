/** Field 浮出式消息行为测试的共用件(元素查找、悬停、紧凑区包装)。 */
import { act, type ReactNode } from "react";

import { byTestId } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FieldErrorDisplayProvider } from "./field-context";
import { pointer } from "./hover-card-test-support";

export function tip(testId = "qty"): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-test-id='${testId}-error-tip']`);
}

export function fieldOf(testId = "qty"): HTMLElement {
  return byTestId(document.body, testId);
}

export function slotOf(testId = "qty"): HTMLElement {
  return fieldOf(testId).querySelector<HTMLElement>("[data-part='field-control']") as HTMLElement;
}

/** 鼠标悬停并等过浮出延迟(300ms)。 */
export async function hover(el: HTMLElement) {
  await pointer(el, "pointerenter");
  await wait(350);
}

export async function wait(ms: number) {
  await act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
}

export function inputOf(testId = "qty"): HTMLInputElement {
  return fieldOf(testId).querySelector("input") as HTMLInputElement;
}

/** 控件 aria-describedby 指向的节点文字。 */
export function describedText(input: HTMLElement): string {
  const ids = (input.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
}

/** 紧凑行编辑区(EditableTable 表格形态的单元格就是这样给的:标签 hidden + 区域 tooltip)。 */
export function Cell({ children }: { children: ReactNode }) {
  return <FieldErrorDisplayProvider value="tooltip">{children}</FieldErrorDisplayProvider>;
}

export type Messages = { error?: string; warning?: string; hint?: string; description?: string };

export function QtyCell({ error, warning, hint, description }: Messages) {
  return (
    <Cell>
      <Field label="数量" labelPlacement="hidden" error={error} warning={warning} hint={hint} description={description} testId="qty">
        <Input />
      </Field>
    </Cell>
  );
}
