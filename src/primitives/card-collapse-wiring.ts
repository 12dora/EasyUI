/**
 * 开发环境:可折叠卡片(`Card collapsible`)的接线检查,由 `card.tsx` 按需加载(不进卡片首屏包,生产构建里整段被剔除)。
 * - 同时给了 `href` / `onClick`:折叠卡片的标题是披露按钮,整卡点击不生效(`console.error`);
 * - 披露按钮落进了折叠面板(包装的标题带不在第一个位置又没有 `markCardHeader`),或卡里根本没有 `CardHeader`(`console.error`);
 * - 标题带之后没有内容:常见于加载中正文按条件渲染,只 `console.warn`。
 * 每张卡(按卡片实例)每条问题只报一次:正文随加载出现 / 消失时不反复刷屏。
 */

const TOGGLE_SELECTOR = "[data-part='card-collapse-toggle']";
const NO_BODY = "标题带之后没有可折叠的正文";

const reported = new WeakMap<object, Set<string>>();

/** 面板 / 标题区的接线问题(已挂载的 DOM 上判定)。 */
function panelWiringProblem(panelId: string | undefined): string | null {
  if (!panelId) return NO_BODY;
  const panel = document.getElementById(panelId);
  if (!panel) return null;
  if (panel.querySelector(TOGGLE_SELECTOR)) return "标题带被收进了折叠面板:包装 CardHeader 的组件请放在第一个位置或用 markCardHeader 标记";
  return panel.parentElement?.querySelector(TOGGLE_SELECTOR) ? null : "卡片里没有 CardHeader,没有展开 / 收起按钮";
}

function reportOnce(card: object, problem: string): void {
  const seen = reported.get(card) ?? new Set<string>();
  if (seen.has(problem)) return;
  seen.add(problem);
  reported.set(card, seen);
  const message = `[EasyUI] <Card collapsible>:${problem}。`;
  // eslint-disable-next-line no-console -- 开发期接线提示
  if (problem === NO_BODY) console.warn(message);
  // eslint-disable-next-line no-console -- 开发期接线提示
  else console.error(message);
}

export function reportCollapsibleWiring(card: object, clickable: boolean, panelId: string | undefined): void {
  if (clickable) reportOnce(card, "可折叠卡片的标题是展开 / 收起按钮,整卡点击(href / onClick)不生效");
  const problem = panelWiringProblem(panelId);
  if (problem) reportOnce(card, problem);
}
