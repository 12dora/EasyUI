// easy-ui/no-raw-motion-duration:宿主不要写原始 Tailwind `duration-*` 或 `transition-all` 类名。
//
// 硬编码 `duration-150` / `duration-200` / `duration-300` / `duration-[200ms]` 绕过了动效 token
// (`--duration-fast` / `--duration-base` / `--duration-page`)与 `MotionPolicy`;
// `transition-all` 会把布局属性一起纳入过渡。
// 改用 `duration-[var(--duration-fast)]` 等 token 类名或 EasyUI 动效原语(`CollapseReveal` / `Disclosure` / `Reveal`)。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-raw-motion-duration -- <理由>`,整文件放行走 options.allow。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { baseUtility, collectClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";

/** 允许 0(显式关闭过渡)与引用 --duration-* token 的写法;其余 duration-<数字> 或非 token 任意值均判为原始时长。 */
const RAW_NUMERIC_DURATION = /^duration-(?!0$)\d+$/;
const RAW_ARBITRARY_DURATION = /^duration-\[(?!var\(--duration-)/;

export function classifyRawMotionToken(token) {
  const utility = baseUtility(token);
  if (utility === "transition-all") return "transitionAll";
  if (RAW_NUMERIC_DURATION.test(utility) || RAW_ARBITRARY_DURATION.test(utility)) return "rawDuration";
  return null;
}

export const noRawMotionDuration = {
  meta: {
    type: "suggestion",
    docs: { description: "宿主不要写原始 duration-* 或 transition-all 类名,时长须来自 --duration-* token 或 EasyUI 动效原语。" },
    schema: [{ type: "object", properties: ALLOW_PROPERTY, additionalProperties: false }],
    messages: {
      rawDuration: "原始时长类 `{{token}}` 绕过了动效 token 与 MotionPolicy：改用 duration-[var(--duration-fast|base|page)] 或 EasyUI 动效原语。",
      transitionAll: "`{{token}}` 会对所有属性（含布局属性）做过渡：只过渡具体属性（transition-colors / transition-opacity / transition-transform）并配动效 token。",
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    return {
      JSXAttribute(node) {
        if (!isClassAttribute(node)) return;
        for (const token of splitClassTokens(collectClassText(node.value))) {
          const messageId = classifyRawMotionToken(token);
          if (messageId) context.report({ node, messageId, data: { token } });
        }
      },
    };
  },
};
