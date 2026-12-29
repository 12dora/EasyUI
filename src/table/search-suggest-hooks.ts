"use client";

/**
 * 建议框的两块状态:
 * - `useSuggestList`:输入 → 远程建议(复用 `useEntitySearch` 的防抖 / 中止 / 保留旧结果)、打开即加载顶层列表、
 *   键盘高亮、输入法组字中不发请求;
 * - `useSuggestChips`:URL 里的 id → 芯片文字(本页建议 / 进程内记过的 / `resolveLabels` 取回的)。
 */

import { useCallback, useEffect, useRef, useState } from "react";

import type { EntityPickerItem } from "../antd/entity-picker";
import { useLabelResolver } from "../antd/entity-picker-value-label";
import { useEntitySearch } from "../antd/use-entity-search";
import { recallItems, suggestSections, type SearchSuggest } from "./search-suggest";

/** 高亮项往上 / 往下移一格(首尾循环);还没有高亮时 ↓ 到第一项、↑ 到最后一项。 */
function stepIndex(current: number, step: 1 | -1, count: number): number {
  if (current < 0) return step > 0 ? 0 : count - 1;
  return (current + step + count) % count;
}

/** 少于 `minChars` 个字(含空输入)按空串加载:宿主返回顶层列表。 */
function queryOf(text: string, minChars: number): string {
  return text.trim().length < minChars ? "" : text;
}

/**
 * 表头漏斗:展开(`visible` 变 true)即按当前输入加载,收起即清掉列表并中止在途请求;
 * 不给 `visible`(手机工具条)不处理,由聚焦加载。
 */
function useLoadWhenShown(visible: boolean | undefined, draft: string, open: (text: string) => void, clear: () => void): void {
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  useEffect(() => {
    if (visible === false) clear();
    else if (visible === true) open(draftRef.current);
  }, [visible, open, clear]);
}

export function useSuggestList<S extends EntityPickerItem>(config: SearchSuggest<S>, binding: { visible?: boolean; draft: string }) {
  const search = useEntitySearch<S>({ load: config.load, debounceMs: config.debounceMs });
  const minChars = config.minChars ?? 1;
  const [active, setActive] = useState(-1);
  const [dismissed, setDismissed] = useState(false);
  const composing = useRef(false);
  const layout = suggestSections(search.query, search.items, config);
  const open = !dismissed && search.status !== "idle";
  const highlighted = open && active >= 0 && active < layout.flat.length ? active : -1;
  const { reset, run } = search;
  const clear = useCallback(() => {
    setActive(-1);
    setDismissed(false);
    reset();
  }, [reset]);
  const show = useCallback(
    (text: string) => {
      setActive(-1);
      setDismissed(false);
      run(queryOf(text, minChars));
    },
    [run, minChars],
  );
  useLoadWhenShown(binding.visible, binding.draft, show, clear);
  const update = (text: string) => {
    setActive(-1);
    setDismissed(false);
    search.schedule(queryOf(text, minChars));
  };
  return {
    status: search.status,
    query: search.query,
    sections: layout.sections,
    tree: layout.tree,
    items: layout.flat,
    open,
    active: highlighted,
    activeItem: highlighted >= 0 ? layout.flat[highlighted] : undefined,
    composing: () => composing.current,
    /** 输入框改动;组字中(`compositionstart` 之后 / 原生 `isComposing`)只改草稿,等 `compositionend` 再搜。 */
    onInput(text: string, nativeComposing: boolean) {
      if (!composing.current && !nativeComposing) update(text);
    },
    onCompositionStart() {
      composing.current = true;
    },
    onCompositionEnd(text: string) {
      composing.current = false;
      update(text);
    },
    /** 手机工具条聚焦:列表没开时按当前输入加载(表头漏斗由展开触发)。 */
    onFocus(text: string) {
      if (!open) show(text);
    },
    /** 有建议时移动高亮并返回 true(调用方据此拦下方向键的光标移动)。 */
    move(step: 1 | -1): boolean {
      if (!open || layout.flat.length === 0) return false;
      setActive((current) => stepIndex(current, step, layout.flat.length));
      return true;
    },
    setActive,
    /** Esc / 点框外:收起列表,下次输入或聚焦再出。 */
    dismiss: () => setDismissed(true),
    /** 单选选中 / 提交 / 漏斗收起后:作废在途请求并清掉结果。 */
    clear,
  };
}

export type SuggestList<S extends EntityPickerItem> = ReturnType<typeof useSuggestList<S>>;

/** 已知记录:进程内记过的、本页建议、`resolveLabels` 取回的,后者覆盖前者。 */
function registryOf<S extends EntityPickerItem>(lists: readonly (readonly S[])[]): Map<string, S> {
  const map = new Map<string, S>();
  for (const list of lists) for (const item of list) map.set(item.id, item);
  return map;
}

export interface SuggestChips<S> {
  /** 芯片 id → 记录(还没取回的不在里面)。 */
  registry: ReadonlyMap<string, S>;
  /** 还有芯片名字在取:芯片显示「加载中」而不是「已删除或无权限」。 */
  pending: boolean;
}

export function useSuggestChips<S extends EntityPickerItem>(config: SearchSuggest<S>, ids: readonly string[], results: readonly S[]): SuggestChips<S> {
  const known = registryOf<S>([recallItems<S>(config.param, config.getLabel), results]);
  const missing = ids.filter((id) => !known.has(id));
  const resolver = useLabelResolver(config.resolveLabels, missing);
  return { registry: registryOf<S>([[...known.values()], [...resolver.resolved.values()]]), pending: resolver.pending };
}
