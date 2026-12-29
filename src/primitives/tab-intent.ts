"use client";

import { useMemo, useRef } from "react";

import { createIntentEpisodes, intentHandlers, type IntentHandlers } from "./intent-episode";

/** 某个页签的意图处理;没给 `onTabIntent` 或页签禁用时返回 undefined(不挂事件)。 */
export type TabIntentFor = (key: string, selected: boolean, disabled: boolean | undefined) => IntentHandlers | undefined;

/**
 * TabList `onTabIntent`:指针移入 / 聚焦到未选中的页签时调一次,宿主在这里预取该页签的内容。
 * 选中的页签同样计入接触(只是不回调):点选后移开再回来,仍按新的一次接触算。
 * 与导航链接的预取同一套接触去重(`intent-episode`):一次接触只调一次,触摸点按不会因随后的聚焦重复触发;
 * 回调走 ref,宿主每次渲染传新函数不会重置接触。
 */
export function useTabIntent(onTabIntent: ((key: string) => void) | undefined): TabIntentFor {
  const handler = useRef(onTabIntent);
  handler.current = onTabIntent;
  const episodes = useMemo(() => createIntentEpisodes(), []);
  const enabled = onTabIntent !== undefined;
  return useMemo<TabIntentFor>(() => {
    if (!enabled) return () => undefined;
    return (key, selected, disabled) => {
      if (disabled) return undefined;
      return intentHandlers(
        (source) => {
          if (episodes.begin(key, source) && !selected) handler.current?.(key);
        },
        (source) => episodes.end(key, source),
      );
    };
  }, [enabled, episodes]);
}
