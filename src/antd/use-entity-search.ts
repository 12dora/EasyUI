"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/** 远程加载:按关键字取一页记录;`signal` 在被新查询取代 / 组件卸载时中止。 */
export type EntityLoad<T> = (query: string, context: { signal: AbortSignal }) => Promise<readonly T[]>;

/** idle:还没搜过;loading:防抖中或请求中;ready:有结果(可能为空);failed:最近一次请求失败。 */
export type EntitySearchStatus = "idle" | "loading" | "ready" | "failed";

export interface EntitySearchState<T> {
  /** 当前结果对应的关键字。 */
  query: string;
  items: readonly T[];
  status: EntitySearchStatus;
}

export interface EntitySearch<T> extends EntitySearchState<T> {
  /** 防抖后再搜(输入时用)。 */
  schedule(query: string): void;
  /** 立即搜(打开下拉时用)。 */
  run(query: string): void;
  /** 作废防抖中与请求中的查询(关闭下拉时用);只保留空关键字的结果。 */
  cancel(): void;
  /** 作废防抖中与请求中的查询并清掉全部结果(含空关键字的);换了父范围、旧结果不再有效时用。 */
  reset(): void;
  /** 撤下防抖中、还没发出的查询(输入法开始组字时用);已有结果保留,在途请求不受影响。 */
  pause(): void;
}

export interface EntitySearchOptions<T> {
  load: EntityLoad<T>;
  /** 默认 250ms。 */
  debounceMs?: number;
}

const INITIAL = { query: "", items: [], status: "idle" } as const;

/**
 * 防抖 + 中止 + 代次守卫的远程搜索。
 * 每次新查询都会中止上一请求并递增代次:即便宿主的 `load` 不理会 signal,
 * 慢请求晚到的结果也会被丢弃,不会覆盖新关键字的结果。
 */
export function useEntitySearch<T>({ load, debounceMs = 250 }: EntitySearchOptions<T>): EntitySearch<T> {
  const [state, setState] = useState<EntitySearchState<T>>(INITIAL);
  // 宿主常传内联箭头函数,放进 ref 里,免得每次渲染都重搜。
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);

  const invalidate = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    controller.current?.abort();
    controller.current = null;
    generation.current += 1;
    return generation.current;
  }, []);

  const start = useCallback((query: string, token: number) => {
    const abort = new AbortController();
    controller.current = abort;
    const isCurrent = () => generation.current === token && !abort.signal.aborted;
    // 包一层 Promise:同步抛错的 load 也走失败分支。
    Promise.resolve()
      .then(() => loadRef.current(query, { signal: abort.signal }))
      .then(
        (items) => {
          if (isCurrent()) setState({ query, items, status: "ready" });
        },
        () => {
          if (isCurrent()) setState({ query, items: [], status: "failed" });
        },
      );
  }, []);

  const run = useCallback(
    (query: string) => {
      const token = invalidate();
      setState((prev) => ({ ...prev, query, status: "loading" }));
      start(query, token);
    },
    [invalidate, start],
  );

  const schedule = useCallback(
    (query: string) => {
      const token = invalidate();
      setState((prev) => ({ ...prev, query, status: "loading" }));
      timer.current = setTimeout(() => {
        timer.current = null;
        start(query, token);
      }, debounceMs);
    },
    [debounceMs, invalidate, start],
  );

  const cancel = useCallback(() => {
    invalidate();
    // 带关键字的结果随关键字一起作废(下次打开输入框是空的);空关键字的结果保留,重开不闪。
    setState((prev) => {
      if (prev.query) return INITIAL;
      return prev.status === "loading" ? { ...prev, status: "idle" } : prev;
    });
  }, [invalidate]);

  const reset = useCallback(() => {
    invalidate();
    setState(INITIAL);
  }, [invalidate]);

  const pause = useCallback(() => {
    // 防抖中时上一请求已在 schedule 里中止,作废代次即可;状态回到空闲,不留「加载中」。
    if (timer.current === null) return;
    invalidate();
    setState((prev) => (prev.status === "loading" ? { ...prev, status: "idle" } : prev));
  }, [invalidate]);

  useEffect(() => () => void invalidate(), [invalidate]);

  return { ...state, schedule, run, cancel, reset, pause };
}

export interface ImeSearchGate {
  /** 输入回调里调用:组字中不搜,其余照常交给 `search`。 */
  gate(text: string): void;
  /** 当前是否在组字中。 */
  composing(): boolean;
  /** 显式清空时调用:结束本次组字会话,之后迟到的 compositionend 丢弃(不再按旧文字搜 / 回填)。 */
  reset(): void;
  /** 挂到包住输入框的元素上(组字事件冒泡上来);React 合成事件与原生事件都可。 */
  compositionHandlers: {
    onCompositionStart(): void;
    onCompositionEnd(event: { target: EventTarget | null }): void;
  };
}

export interface ImeSearchGateOptions {
  /** 开始组字:通常撤下组字前还在防抖的查询(`EntitySearch.pause`)。 */
  onStart?(): void;
  /** 上屏:先于 `search` 调用,交出上屏后的文字(宿主值没跟上时据此回填)。 */
  onCommit?(text: string): void;
}

/**
 * 输入法组字中不发远程搜索:组字中的拼音 / 假名不是要搜的词,逐键请求只会白白打接口。
 * 开始组字时撤下还在防抖的查询;compositionend 时以上屏的文字搜一次(与 `SearchInput` 一致)。rc-select 组字中照常回调 onSearch,
 * 上屏文字与组字末态相同时 compositionend 也不再回调,所以组字状态只能自己听事件。
 */
export function useImeSearchGate(search: (text: string) => void, options?: ImeSearchGateOptions): ImeSearchGate {
  const composingRef = useRef(false);
  const discardRef = useRef(false);
  const latest = useRef({ search, options });
  useLayoutEffect(() => {
    latest.current = { search, options };
  });
  const gate = useCallback((text: string) => {
    if (!composingRef.current) latest.current.search(text);
  }, []);
  const composing = useCallback(() => composingRef.current, []);
  const reset = useCallback(() => {
    if (composingRef.current) discardRef.current = true;
    composingRef.current = false;
  }, []);
  const compositionHandlers = useMemo(
    () => ({
      onCompositionStart() {
        composingRef.current = true;
        discardRef.current = false;
        latest.current.options?.onStart?.();
      },
      onCompositionEnd(event: { target: EventTarget | null }) {
        const discarded = discardRef.current;
        composingRef.current = false;
        discardRef.current = false;
        const value = (event.target as { value?: unknown }).value;
        if (discarded || typeof value !== "string") return;
        latest.current.options?.onCommit?.(value);
        latest.current.search(value);
      },
    }),
    [],
  );
  return { gate, composing, reset, compositionHandlers };
}
