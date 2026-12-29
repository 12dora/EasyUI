/**
 * 菜单键盘导航的纯逻辑(无 React、无 DOM)。
 * 不可用的菜单项(置灰并带原因)仍可聚焦 —— WAI-ARIA 菜单约定,读屏才念得到为什么不能用。
 */

export const MENU_NAV_KEYS = ["ArrowDown", "ArrowUp", "Home", "End"] as const;
export type MenuNavKey = (typeof MENU_NAV_KEYS)[number];

export function isMenuNavKey(key: string): key is MenuNavKey {
  return (MENU_NAV_KEYS as readonly string[]).includes(key);
}

/** 竖向移动的方向键 → 步长(↓ = 1,↑ = −1);不是这两个键为 null。列表 / 建议框 / 面板的 ↑↓ 移动共用这一处判定。 */
export function verticalStepOf(key: string): 1 | -1 | null {
  if (key === "ArrowDown") return 1;
  return key === "ArrowUp" ? -1 : null;
}

/** 方向键循环移动;当前没有焦点项(-1)时 ↓ 到第一项、↑ 到最后一项。 */
export function navTargetIndex(key: MenuNavKey, current: number, count: number): number {
  if (count <= 0) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (current < 0) return key === "ArrowDown" ? 0 : count - 1;
  const delta = key === "ArrowDown" ? 1 : -1;
  return (current + delta + count) % count;
}

/** 可打印的单个字符(排除修饰键组合),用于 typeahead。 */
export function isTypeaheadKey(event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean {
  return event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** 同一个字符连按 = 在同首字母的项之间轮转;否则按累积前缀匹配。 */
function isRepeatedChar(query: string): boolean {
  return query.length > 1 && [...query].every((char) => char === query[0]);
}

function typeaheadStart(current: number, query: string, repeated: boolean): number {
  if (current < 0) return 0;
  return query.length === 1 || repeated ? current + 1 : current;
}

function startsWith(text: string | undefined, needle: string): boolean {
  return (text ?? "").trim().toLocaleLowerCase().startsWith(needle);
}

/**
 * 从当前项之后开始(循环)找文本以 query 开头的项,大小写不敏感;找不到返回 -1。
 * 累积前缀(如 "de")从当前项本身开始找,这样继续输入不会跳离已匹配的项。
 */
export function typeaheadIndex(texts: readonly string[], current: number, query: string): number {
  if (texts.length === 0 || query === "") return -1;
  const repeated = isRepeatedChar(query);
  const needle = (repeated ? query.charAt(0) : query).toLocaleLowerCase();
  const start = typeaheadStart(current, query, repeated);
  for (let step = 0; step < texts.length; step += 1) {
    const index = (start + step) % texts.length;
    if (startsWith(texts[index], needle)) return index;
  }
  return -1;
}
