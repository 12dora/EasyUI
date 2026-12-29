// easy-ui/no-arbitrary-type-spacing:宿主用任意像素值调字号或"挪几像素"对齐。
//
// `text-[13px]` 绕开了带固定行高的字号 token,`mt-[3px]` / `top-[2px]` 这种像素微调是在
// 补结构上的错位 —— 换一个字号、换一行文案就又歪了。改用排版 token
// (text-body / text-caption …)与 Card / ListRow 的定高槽位。
import { baseUtility, collectClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";

const PX = String.raw`\d+(?:\.\d+)?px`;

/** 被禁的任意像素工具类(作用在去掉变体前缀之后的本体上)。 */
export const ARBITRARY_PX_PATTERNS = [
  new RegExp(`^text-\\[${PX}\\]$`),
  new RegExp(`^-?m[tblrxy]?-\\[-?${PX}\\]$`),
  new RegExp(`^p[tb]?-\\[${PX}\\]$`),
  new RegExp(`^-?top-\\[-?${PX}\\]$`),
];

/** 类名 token 里命中的那些(原样返回,带变体前缀,方便定位)。 */
export function findArbitraryPxTokens(tokens) {
  return tokens.filter((token) => {
    const utility = baseUtility(token);
    return ARBITRARY_PX_PATTERNS.some((pattern) => pattern.test(utility));
  });
}

export const noArbitraryTypeSpacing = {
  meta: {
    type: "suggestion",
    docs: { description: "宿主不要用任意像素字号 / 像素微调间距,用排版 token 与组件槽位。" },
    schema: [],
    messages: {
      arbitraryPx: "任意像素值 `{{token}}`:字号用 text-body / text-caption 等 token,对齐交给 Card / ListRow 的定高槽位。",
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (!isClassAttribute(node)) return;
        for (const token of findArbitraryPxTokens(splitClassTokens(collectClassText(node.value)))) {
          context.report({ node, messageId: "arbitraryPx", data: { token } });
        }
      },
    };
  },
};
