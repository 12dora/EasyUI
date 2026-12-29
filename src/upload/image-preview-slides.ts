"use client";

/**
 * ImagePreview 的幻灯片地址(内部模块):受保护的 src 经 `DisplayUrlCache.acquire()` 换成 blob URL。
 * - 只在打开期间、只持有当前张与前后各一张(翻页时下一张已在取);翻出这个窗口的张立即 release,
 *   长图集一路翻下去也只占 3 张的内存(再翻回来由 DisplayUrlCache 重新取)。
 * - 关闭、卸载、换缓存时全部 release;加载中的结果到达时已不在窗口(或已关闭)就直接 release,不再更新状态。
 * - http(s) / data / blob 直接显示,不走缓存。
 */
import { useEffect, useRef, useState } from "react";

import { isPassthroughSrc, type DisplayUrlCache } from "./display-url-cache";
import { protectedSrcKey } from "./protected-src";

export type SlideState = { status: "pending" } | { status: "ready"; url: string; mime?: string } | { status: "failed" };

const PENDING: SlideState = { status: "pending" };
const FAILED: SlideState = { status: "failed" };
const EMPTY: ReadonlyMap<string, SlideState> = new Map();
const NOTHING_TO_RELEASE = () => undefined;

interface Session {
  closed: boolean;
  /** 会话结束(关闭 / 卸载 / 换缓存)时中止在途的取图;未打开的占位会话没有。 */
  controller: AbortController | null;
  /** 已发起的键 → release(加载中为 null)。 */
  held: Map<string, (() => void) | null>;
  /** 当前窗口(当前张与前后各一张)里的键。 */
  wanted: ReadonlySet<string>;
}

type Load = (idOrSrc: string, signal: AbortSignal) => Promise<Blob>;
type SetUrls = (update: (prev: ReadonlyMap<string, SlideState>) => ReadonlyMap<string, SlideState>) => void;

export interface SlideUrlOptions {
  sources: readonly string[];
  open: boolean;
  index: number;
  load: Load | undefined;
  cache: DisplayUrlCache;
}

/** 当前张与前后各一张里需要走缓存的键(换行拼接,作 effect 依赖)。 */
function windowKeys(sources: readonly string[], index: number): string {
  const keys: string[] = [];
  for (let i = index - 1; i <= index + 1; i += 1) {
    const src = sources[i];
    if (src === undefined || isPassthroughSrc(src)) continue;
    const key = protectedSrcKey(src);
    if (key !== "") keys.push(key);
  }
  return keys.join("\n");
}

/** 结果到达时是否还要:会话未关且仍在窗口里。 */
const stillWanted = (session: Session, key: string) => !session.closed && session.wanted.has(key);

function acquireInto(session: Session, key: string, load: Load | undefined, cache: DisplayUrlCache, setUrls: SetUrls): void {
  if (session.held.has(key) || !load) return;
  session.held.set(key, null);
  const update = (state: SlideState) => setUrls((prev) => new Map(prev).set(key, state));
  cache.acquire(key, (signal) => load(key, signal), { signal: session.controller?.signal }).then(
    (handle) => {
      if (!stillWanted(session, key)) {
        session.held.delete(key);
        return handle.release();
      }
      session.held.set(key, handle.release);
      update(handle.url ? { status: "ready", url: handle.url, mime: handle.mime } : FAILED);
    },
    () => {
      if (!stillWanted(session, key)) return void session.held.delete(key);
      // 失败也算「已取完」:翻出窗口时删掉条目,翻回来再取一次
      session.held.set(key, NOTHING_TO_RELEASE);
      update(FAILED);
    },
  );
}

/** 释放翻出窗口的张;加载中的留着条目,结果到达时由 acquireInto 释放(避免同键重复 acquire)。 */
function releaseOutside(session: Session, setUrls: SetUrls): void {
  const dropped: string[] = [];
  for (const [key, release] of session.held) {
    if (session.wanted.has(key) || release === null) continue;
    release();
    session.held.delete(key);
    dropped.push(key);
  }
  if (dropped.length === 0) return;
  setUrls((prev) => {
    const next = new Map(prev);
    for (const key of dropped) next.delete(key);
    return next;
  });
}

/** 返回按 src 取幻灯片状态的函数。 */
export function useSlideUrls({ sources, open, index, load, cache }: SlideUrlOptions): (src: string) => SlideState {
  const [urls, setUrls] = useState(EMPTY);
  const sessionRef = useRef<Session>({ closed: true, controller: null, held: new Map(), wanted: new Set() });
  /** 宿主常传内联箭头函数:不随 load 身份变化重新取。 */
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  // 先于取数 effect 声明:打开时先建会话;关闭 / 卸载 / 换缓存时整批释放。
  useEffect(() => {
    if (!open) return undefined;
    const session: Session = { closed: false, controller: new AbortController(), held: new Map(), wanted: new Set() };
    sessionRef.current = session;
    return () => {
      session.closed = true;
      session.controller?.abort();
      for (const release of session.held.values()) release?.();
      session.held.clear();
      setUrls(EMPTY);
    };
  }, [open, cache]);
  const keys = open ? windowKeys(sources, index) : "";
  useEffect(() => {
    const session = sessionRef.current;
    if (session.closed) return;
    session.wanted = new Set(keys === "" ? [] : keys.split("\n"));
    releaseOutside(session, setUrls);
    for (const key of session.wanted) acquireInto(session, key, loadRef.current, cache, setUrls);
  }, [keys, cache]);
  return (src) => {
    const text = src.trim();
    if (isPassthroughSrc(text)) return { status: "ready", url: text };
    const key = protectedSrcKey(text);
    if (key === "" || !load) return FAILED;
    return urls.get(key) ?? PENDING;
  };
}
