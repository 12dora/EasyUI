"use client";

/**
 * EntityPicker 的状态 hook:输入框文字与下拉开合 → 搜索时机、最近使用、已知记录与提交、「新建」入口的开合。
 * 返回的回调身份稳定(宿主表单重渲染、内联 `recent` / `onChange` 不会让传给 antd Select 的 props 换身份)。
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { EntityPickerItem, EntityPickerProps } from "./entity-picker";
import { pushEntityRecent, readEntityRecent, type EntityRecentOptions } from "./entity-recent";
import type { ChangeSource } from "./parent-scope";
import { useImeSearchGate, type EntitySearch, type ImeSearchGate } from "./use-entity-search";

const EMPTY: readonly never[] = [];

/** 身份恒定的回调,调用时跑最近一次已提交渲染给的那份;只用于事件 / effect 里调用的处理函数。 */
export function useLatestHandler<A extends unknown[], R>(handler: (...args: A) => R): (...args: A) => R {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}

/** 宿主常传内联数组:与上一次逐项 `Object.is` 相等时沿用上一次的数组。 */
export function useStableList<V>(list: readonly V[] | undefined): readonly V[] | undefined {
  const ref = useRef(list);
  const prev = ref.current;
  const same = prev === list || (prev !== undefined && list !== undefined && prev.length === list.length && prev.every((item, index) => Object.is(item, list[index])));
  if (!same) ref.current = list;
  return ref.current;
}

/** 已选 id(单选 0 / 1 个);内容不变时返回同一个数组。 */
export function useSelectedIds<T extends EntityPickerItem>(props: EntityPickerProps<T>): readonly string[] {
  let ids: readonly string[] = EMPTY;
  if (props.multiple) ids = props.value ?? EMPTY;
  else if (props.value) ids = [props.value];
  return useStableList(ids) ?? EMPTY;
}

interface TriggerOptions<T> {
  search: EntitySearch<T>;
  searchOnOpen: boolean;
  /** 多选:选中后下拉不关,清空关键字后要立刻重搜空关键字。 */
  multiple: boolean;
  onOpened(): void;
}

export interface SearchTriggers {
  searchText: string;
  onSearch(text: string): void;
  onOpenChange(open: boolean): void;
  resetQuery(): void;
  /** 挂到包住 Select 的元素上:组字中不搜,上屏后搜一次。 */
  compositionHandlers: ImeSearchGate["compositionHandlers"];
}

/**
 * 输入框文字(受控)+ 下拉开合 → 何时立即搜、何时防抖、何时作废。
 * 受控是因为 rc-select 选中后只在内部清空输入框、不回调 onSearch:
 * 不受控的话下次打开会按旧关键字搜,「最近使用」也一直被藏着。
 */
export function useSearchTriggers<T>({ search, searchOnOpen, multiple, onOpened }: TriggerOptions<T>): SearchTriggers {
  const [searchText, setSearchText] = useState("");
  const queryRef = useRef("");
  const openRef = useRef(false);
  const { schedule, run, cancel, pause } = search;
  const setQuery = useCallback((text: string) => {
    queryRef.current = text;
    setSearchText(text);
  }, []);
  // 下拉关着时 rc-select 清空输入框也会回调 "",不必为此请求。
  // 开始组字时撤下组字前还在防抖的查询。
  const ime = useImeSearchGate(
    (text) => {
      if (openRef.current || text) schedule(text);
    },
    { onStart: pause },
  );
  const { gate, composing } = ime;
  const onSearch = useCallback(
    (text: string) => {
      setQuery(text);
      gate(text);
    },
    [gate, setQuery],
  );
  const onOpenChange = useCallback(
    (open: boolean) => {
      openRef.current = open;
      if (!open) {
        setQuery("");
        cancel();
        return;
      }
      onOpened();
      // 组字中敲字打开的下拉:输入框里是没上屏的草稿,不搜(也不按 searchOnOpen 搜空关键字),上屏后由 compositionend 搜。
      if (composing()) return;
      if (searchOnOpen || queryRef.current) run(queryRef.current);
    },
    [cancel, composing, onOpened, run, searchOnOpen, setQuery],
  );
  /** 选中 / 清除后:关键字归零;多选下拉仍开着,立刻按空关键字重搜(列表与最近使用回到初始)。 */
  const resetQuery = useCallback(() => {
    const hadQuery = queryRef.current !== "";
    setQuery("");
    if (hadQuery && multiple && openRef.current) run("");
  }, [multiple, run, setQuery]);
  return { searchText, onSearch, onOpenChange, resetQuery, compositionHandlers: ime.compositionHandlers };
}

export function useRecent<T extends EntityPickerItem>(recent: false | EntityRecentOptions<T> | undefined) {
  const [items, setItems] = useState<readonly T[]>([]);
  // 每次打开都重读:同页的另一个选择器可能刚写过同一个键。
  const refresh = useLatestHandler(() => {
    if (recent) setItems(readEntityRecent(recent));
  });
  const push = useLatestHandler((picked: readonly T[]) => {
    if (recent && picked.length) setItems(pushEntityRecent(recent, picked));
  });
  return { items: recent ? items : EMPTY, refresh, push };
}

function resolveItems<T extends EntityPickerItem>(ids: readonly string[], registry: ReadonlyMap<string, T>): T[] {
  const out: T[] = [];
  for (const id of ids) {
    const item = registry.get(id);
    if (item) out.push(item);
  }
  return out;
}

interface SelectionInput<T extends EntityPickerItem> {
  props: EntityPickerProps<T>;
  selectedIds: readonly string[];
  /** 已按内容稳定过的 `selectedItems`。 */
  selectedItems: readonly T[] | undefined;
  results: readonly T[];
  recentItems: readonly T[];
  pushRecent(picked: readonly T[]): void;
  /** 每次提交后调用(清空关键字)。 */
  afterCommit(): void;
}

/** 已知记录(已选 → 最近使用 → 本次选中 → 当前结果,后者以最新数据覆盖前者)与提交;`commit` 身份恒定。 */
export function useSelection<T extends EntityPickerItem>(input: SelectionInput<T>) {
  const { props, selectedIds, selectedItems, results, recentItems, pushRecent, afterCommit } = input;
  const [picked, setPicked] = useState<readonly T[]>(EMPTY);
  const [typed, setTyped] = useState<ReadonlySet<string>>(() => new Set());
  const registry = useMemo(() => {
    const map = new Map<string, T>();
    for (const list of [selectedItems ?? EMPTY, recentItems, picked, results]) for (const item of list) map.set(item.id, item);
    return map;
  }, [picked, recentItems, results, selectedItems]);
  const commit = useLatestHandler((ids: string[], source: ChangeSource = "user") => {
    const before = new Set(selectedIds);
    const items = resolveItems(ids, registry);
    const added = items.filter((item) => !before.has(item.id));
    // 选过的记录留在本地,换关键字后已选项仍能显示名字。
    if (added.length) setPicked((prev) => [...added, ...prev]);
    const free = ids.filter((id) => !registry.has(id) && !before.has(id));
    if (free.length) setTyped((prev) => new Set([...prev, ...free]));
    pushRecent(added);
    afterCommit();
    if (props.multiple) props.onChange(ids, items, { source });
    else props.onChange(ids[0] ?? null, items, { source });
  });
  return { registry, typed, commit };
}

/**
 * 有「新建」入口时由选择器接管开合:点入口要能关下拉(antd 受控 `open` 才关得掉)。
 * 开合状态一直记着,入口中途出现时与下拉实际状态一致;没有入口时不下发 `open`。
 */
export function useCreateOpen(hasAction: boolean, onOpenChange: (open: boolean) => void) {
  const [open, setOpen] = useState(false);
  const change = useCallback(
    (next: boolean) => {
      setOpen(next);
      onOpenChange(next);
    },
    [onOpenChange],
  );
  const close = useCallback(() => change(false), [change]);
  return { open: hasAction ? open : undefined, onOpenChange: change, close };
}
