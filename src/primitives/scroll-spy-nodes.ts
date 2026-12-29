"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import { nearestScrollContainer } from "./scroll-container";
import { throttleFrame } from "./scroll-spy-watch";

/**
 * 滚动跟随的分区节点与滚动区:按 id 收集,并在节点「过期」时重新收集。
 *
 * 过期 = 某个 id 的节点已脱离文档(同 id 的分区被整块重挂:keyed 重挂、页内切换),
 * 或某个 id 当时没找到、现在文档里有了(分区晚于目录挂载:Suspense、骨架、数据还在取),
 * 或滚动区本身已脱离文档(滚动容器被换掉、分区节点仍在)。
 * 不重新收集时,前者全读成 0 矩形、当前项冻住;后者滚动区回落成视口,工作区 `<main>` 的滚动再也听不到。
 */
export interface SectionNodes {
  nodesRef: RefObject<Map<string, Element>>;
  rootRef: RefObject<Element | null>;
  /** 每次重新收集 +1:监听与尺寸观察按它重挂。 */
  epoch: number;
  /** 立刻(同步)收集一遍,写进两个 ref;返回是否所有 id 都找到了。 */
  sync: () => boolean;
  /** 过期就同步重收并让监听重挂,返回是否重收了。挂载后第一次 `sync` 之前不算过期。 */
  refresh: () => boolean;
}

export function useSectionNodes(idsKey: string): SectionNodes {
  const nodesRef = useRef<Map<string, Element>>(new Map());
  const rootRef = useRef<Element | null>(null);
  const syncedRef = useRef(false);
  const [epoch, setEpoch] = useState(0);

  const sync = useCallback(() => {
    const nodes = collectSections(idsKey);
    const first = nodes.values().next().value;
    nodesRef.current = nodes;
    rootRef.current = first ? nearestScrollContainer(first) : null;
    syncedRef.current = true;
    return nodes.size === idList(idsKey).length;
  }, [idsKey]);

  const refresh = useCallback(() => {
    if (!syncedRef.current || !isStale(nodesRef.current, rootRef.current, idsKey)) return false;
    sync();
    setEpoch((value) => value + 1);
    return true;
  }, [idsKey, sync]);

  // 调用方组件每次重渲染都顺手查一次(便宜:每个 id 一次 getElementById)。
  // `SectionNav` 是 memo:宿主重渲染而 `items` 不变时到不了这里,靠的是滚动 / 尺寸变化 / 点击时的 `refresh`。
  useEffect(() => {
    refresh();
  });

  return { nodesRef, rootRef, epoch, sync, refresh };
}

/**
 * 还有 id 没找到时,在整个文档上以捕获阶段听滚动(元素自己的 `scroll` 不冒泡,捕获阶段收得到):
 * 分区出现后的第一次滚动就重收。全部找到后不挂;按帧节流(页内任何滚动区都会触发它)。
 * 永远不会渲染的 id(无权限隐藏的分区)会让它一直挂着:`items` 只列会渲染的分区。
 */
export function watchPending(complete: boolean, refresh: () => void): () => void {
  if (complete || typeof document === "undefined") return () => undefined;
  const frame = throttleFrame(refresh);
  document.addEventListener("scroll", frame.schedule, { capture: true, passive: true });
  window.addEventListener("resize", frame.schedule);
  return () => {
    frame.cancel();
    document.removeEventListener("scroll", frame.schedule, { capture: true });
    window.removeEventListener("resize", frame.schedule);
  };
}

function idList(idsKey: string): string[] {
  return idsKey.split("\n").filter((id) => id !== "");
}

function isStale(nodes: ReadonlyMap<string, Element>, root: Element | null, idsKey: string): boolean {
  if (root !== null && !root.isConnected) return true;
  return idList(idsKey).some((id) => {
    const node = nodes.get(id);
    return node ? !node.isConnected : document.getElementById(id) !== null;
  });
}

function collectSections(idsKey: string): Map<string, Element> {
  const nodes = new Map<string, Element>();
  for (const id of idList(idsKey)) {
    const node = document.getElementById(id);
    if (node) nodes.set(id, node);
  }
  return nodes;
}
