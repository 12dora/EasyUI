const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * 按键目标自己就在接收输入:输入框 / 多行框 / 下拉(按标签)与可编辑区(`isContentEditable`)。
 * 全局快捷键、翻页键遇到它们要让出按键;库内唯一的判定(只看目标本身,不向上找祖先)。
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || TYPING_TAGS.has(target.tagName);
}
