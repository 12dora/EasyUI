import type { ReactElement } from "react";

/**
 * 多选折叠项「+N」(`maxTagCount` 放不下的部分):`TreePicker` 与 `FieldTagInput` 共用这一个样子 ——
 * 纯文字 `+N`,套在 antd 自己的折叠项容器里;`testId` 给了就落成 `${testId}-rest`。
 */
export function renderSelectRest(testId?: string) {
  return function renderRest(omitted: readonly unknown[]): ReactElement {
    return <span data-test-id={testId ? `${testId}-rest` : undefined}>{`+${omitted.length}`}</span>;
  };
}
