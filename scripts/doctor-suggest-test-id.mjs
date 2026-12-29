// `easyui-doctor --suggest` 的 test-id 检测器:库组件上已移除的 `data-test-id` / `dataTestId` 属性。
// 与 `easyui-codemod test-id-props` 同一个规划器(codemod-test-id-props.mjs):这里提示什么,codemod 就改成什么。
import { planTestIdProps } from "./codemod-test-id-props.mjs";

/** 库的大写组件上的 `data-test-id` / `dataTestId`：每处一条,已有 testId 的元素不报(codemod 也不改)。 */
export function detectTestIdProps(ctx) {
  const { fixes } = planTestIdProps({ ts: ctx.ts, sf: ctx.sf });
  return fixes.map((fix) => ({
    id: "suggest-test-id-props",
    file: ctx.file,
    line: fix.line,
    detail: `<${fix.tag}> 的 \`${fix.from}\` 在 0.12 已移除（TypeScript 不检查带连字符的属性，测试 id 会静默丢失）`,
    fix: "改名为 `testId`（`easyui-codemod test-id-props` 可批量改写；小写 DOM 元素的 `data-test-id` 不用改）。",
    replacement: fix.replacement,
  }));
}
