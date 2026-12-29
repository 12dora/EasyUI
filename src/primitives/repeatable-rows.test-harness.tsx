/** RepeatableRows 行为测试共用的宿主外壳与行 key 读取(两份测试文件共用)。 */
import { useState } from "react";

import { RepeatableRows, type RepeatableRowsProps } from "./repeatable-rows";

export interface Clause {
  id: string;
  word: string;
}

let seq = 0;
const newClause = (): Clause => ({ id: `n${++seq}`, word: "" });

export type HarnessProps = Partial<RepeatableRowsProps<Clause>> & { initial?: Clause[] };

export function Harness({ initial = [{ id: "a", word: "螺栓" }, { id: "b", word: "垫片" }], ...rest }: HarnessProps) {
  const [items, setItems] = useState<Clause[]>(initial);
  return (
    <RepeatableRows<Clause>
      items={items}
      getKey={(item) => item.id}
      onChange={setItems}
      createItem={newClause}
      renderRow={(row) => <input aria-label="关键词" defaultValue={row.item.word} data-test-id={`${row.testId}-word`} />}
      testId="clauses"
      {...rest}
    />
  );
}

export function rowKeys(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll<HTMLElement>("[data-part='repeatable-rows-row']")).map(
    (row) => `${row.dataset.rowKey}${row.dataset.exiting ? ":exiting" : ""}`,
  );
}
