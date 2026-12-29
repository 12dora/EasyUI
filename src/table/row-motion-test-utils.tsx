import { act, type RefObject } from "react";

import { useRowMotion, type UseRowMotionOptions } from "./row-motion";

/** 行动画测试共用:一行 = `li[data-row-key]`,宿主 onRow 给 `host-<id>` 类(验证不被吃掉)。 */
export interface MotionRow {
  id: string;
  name?: string;
  status?: string;
  children?: MotionRow[];
}

const keyOf = (row: MotionRow) => row.id;

export function MotionProbe({ rows, options }: { rows: MotionRow[]; options: UseRowMotionOptions<MotionRow> }) {
  const motion = useRowMotion(rows, keyOf, options);
  const onRow = motion.withRowMotion((row) => ({ className: `host-${row.id}` }));
  return (
    <ul ref={motion.containerRef as RefObject<HTMLUListElement>}>
      {motion.rows.map((row, index) => (
        <li key={row.id} data-row-key={row.id} {...onRow(row, index)}>
          {row.name ?? row.id}
        </li>
      ))}
    </ul>
  );
}

export function rowsIn(host: ParentNode, selector = "li[data-row-key]"): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(selector));
}

export function keysIn(host: ParentNode, selector?: string): (string | null)[] {
  return rowsIn(host, selector).map((row) => row.getAttribute("data-row-key"));
}

export function rowWithKey(host: ParentNode, key: string, selector = "li"): HTMLElement {
  const node = host.querySelector<HTMLElement>(`${selector}[data-row-key='${key}']`);
  if (!node) throw new Error(`缺少行 ${key}`);
  return node;
}

/** 有类名的行 key。 */
export function keysWithClass(host: ParentNode, className: string, selector = "li"): string[] {
  return rowsIn(host, `${selector}.${className}`).map((row) => row.getAttribute("data-row-key") ?? "");
}

export function animationEnd(element: Element, animationName: string): Promise<void> {
  return act(async () => {
    const event = new Event("animationend", { bubbles: true });
    Object.defineProperty(event, "animationName", { value: animationName });
    element.dispatchEvent(event);
  });
}
