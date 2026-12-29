// easy-ui/no-adhoc-card:宿主在 JSX 上手写"表面配方"(圆角 + 边框 + 纸面底色或阴影)。
//
// 这种手搓卡片不进 Card 的结构(flex 列、h-full、定高 header / 钉底 footer),同排卡片
// 就会高矮不齐、标题行与底栏对不上。改用 `@easy-enterprise/ui/primitives` 的 Card。
// EasyUI 自己的 src 合法地构造表面,由 EasyUI 的 eslint.config.mjs 关掉这条规则。
import { baseUtility, collectClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";

const RADIUS = /^rounded(?:-(?!none$)[\w[\]().,%-]+)?$/;
const BORDER = /^border(?:-(?:[1-9]\d*|\[[^\]]*\]))?$/;
const SURFACE = /^(?:bg-paper(?:\/[\w.[\]]+)?|shadow(?:-(?!none$)[\w[\]().,%-]+)?)$/;

/** 一组类名是否凑齐了表面配方的三要素。 */
export function isSurfaceRecipe(tokens) {
  const utilities = tokens.map(baseUtility);
  return [RADIUS, BORDER, SURFACE].every((pattern) => utilities.some((utility) => pattern.test(utility)));
}

export const noAdhocCard = {
  meta: {
    type: "suggestion",
    docs: { description: "宿主不要手写卡片表面(rounded + border + bg-paper/shadow),用 EasyUI Card。" },
    schema: [],
    messages: {
      adhocCard: "手写的卡片表面(圆角 + 边框 + 底色/阴影):改用 EasyUI 的 Card / CardHeader / CardFooter。",
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (!isClassAttribute(node)) return;
        if (isSurfaceRecipe(splitClassTokens(collectClassText(node.value)))) {
          context.report({ node, messageId: "adhocCard" });
        }
      },
    };
  },
};
