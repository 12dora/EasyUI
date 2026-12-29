/**
 * `PlateInput` 行为测试共用:受控 Harness(值显示在 `value` 节点)与查找 / 按键助手。节点都按 test id 在整页里找(浮层挂在 body)。
 */
import { act, useState } from "react";

import { byTestId } from "../enterprise/behavior-test-utils";
import { PlateInput, type PlateInputProps } from "./plate-input";

export function Harness(props: Omit<PlateInputProps, "value" | "onChange"> & { initial?: string }) {
  const { initial = "", ...rest } = props;
  const [value, setValue] = useState(initial);
  return (
    <>
      <PlateInput {...rest} value={value} onChange={setValue} testId="plate" />
      <output data-test-id="value">{value}</output>
    </>
  );
}

export const inputOf = () => byTestId(document.body, "plate") as HTMLInputElement;
export const provinceOf = () => byTestId(document.body, "plate-province");
export const valueOf = () => byTestId(document.body, "value").textContent;
export const optionTexts = () => [...document.querySelectorAll("[data-test-id='plate-option']")].map((node) => node.textContent);
export const panelOpen = () => document.querySelector("[data-test-id='plate-provinces']") !== null;
export const focusedCell = () => (document.activeElement as HTMLElement | null)?.textContent;
/** `plate-${name}` 节点(尾字格、挂车一段等;没有为 null)。 */
export const part = (name: string) => document.querySelector<HTMLElement>(`[data-test-id='plate-${name}']`);
export const trailerOf = () => part("trailer") as HTMLInputElement;

export async function key(target: Element, keyName: string, init: KeyboardEventInit & { keyCode?: number } = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true, ...init });
  if (init.keyCode !== undefined) Object.defineProperty(event, "keyCode", { value: init.keyCode });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

/** 鼠标点击(`detail: 1`;键盘触发的 click 是 0)。 */
export async function mouseClick(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });
}
