/**
 * 「意图接触」去重:导航链接的预取(NavIntentProvider `onPrefetch`)与页签的预取(TabList `onTabIntent`)共用同一套规则。
 *
 * - 一次接触 = 指针停留或保持焦点;同一个 key 在一次接触内只触发一次,两个来源都离开后接触结束,
 *   再移入 / 再聚焦算新的一次。
 * - 同一时刻只有一个 key 处于接触中:移到另一个 key 即开始新的接触。
 * - 触摸没有「悬停」:触摸指针的 `pointerleave`(抬手即发)不结束接触,同一次点按随后的聚焦不再重复触发。
 */

/** 一次接触的来源:指针停留、键盘 / 点击焦点。 */
export type IntentSource = "pointer" | "focus";

export interface IntentEpisodes {
  /** 开始(或延续)对 `key` 的接触;返回 true 表示接触刚开始,调用方此时触发一次。 */
  begin: (key: string, source: IntentSource) => boolean;
  /** 该来源离开 `key`;来源都离开后接触结束。 */
  end: (key: string, source: IntentSource) => void;
}

export function createIntentEpisodes(): IntentEpisodes {
  let episode: { key: string; sources: Set<IntentSource> } | null = null;
  return {
    begin: (key, source) => {
      if (episode?.key === key) {
        episode.sources.add(source);
        return false;
      }
      episode = { key, sources: new Set([source]) };
      return true;
    },
    end: (key, source) => {
      if (episode?.key !== key) return;
      episode.sources.delete(source);
      if (episode.sources.size === 0) episode = null;
    },
  };
}

/** 展开到触发元素(链接 / 页签)上的指针与焦点处理。 */
export interface IntentHandlers {
  onPointerEnter: () => void;
  onPointerLeave: (event: { pointerType: string }) => void;
  onFocus: () => void;
  onBlur: () => void;
}

/** 把 begin / end 接到元素事件上;触摸的 `pointerleave` 不结束接触(见模块说明)。 */
export function intentHandlers(begin: (source: IntentSource) => void, end: (source: IntentSource) => void): IntentHandlers {
  return {
    onPointerEnter: () => begin("pointer"),
    onPointerLeave: (event) => {
      if (event.pointerType !== "touch") end("pointer");
    },
    onFocus: () => begin("focus"),
    onBlur: () => end("focus"),
  };
}
