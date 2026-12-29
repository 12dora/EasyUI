"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { compactText, findInPage, pageTextOf, stepMatch, type PdfFindHit, type PdfPageText } from "./pdf-find-model";
import type { PdfPageHit } from "./pdf-text-layer";
import type { PdfjsDocument } from "./pdfjs-like";

const EMPTY_PAGE: PdfPageText = { items: [], eol: [] };
const NO_PAGE_HITS: readonly PdfPageHit[] = [];
const NO_HITS: readonly PdfFindHit[] = [];

interface TextsState {
  doc: PdfjsDocument;
  texts: readonly (PdfPageText | undefined)[];
  done: boolean;
}

async function pageText(doc: PdfjsDocument, pageNumber: number): Promise<PdfPageText> {
  try {
    const page = await doc.getPage(pageNumber);
    return page.getTextContent ? pageTextOf(await page.getTextContent()) : EMPTY_PAGE;
  } catch {
    // 某页取不到文字(损坏 / 纯图片)只是这页没有命中,不让整份查找失败。
    return EMPTY_PAGE;
  }
}

/** 每取这么多页提交一次(另加第 1 页与取完时):长文档不逐页重渲染、不逐页重拼命中。 */
const TEXT_BATCH = 8;

/** 逐页取文字(按页序,前面的页先有命中);已取过的页跳过,分批提交。 */
async function extractTexts(doc: PdfjsDocument, start: readonly (PdfPageText | undefined)[], cancelled: () => boolean, onBatch: (state: TextsState) => void) {
  const texts = [...start];
  for (let n = 1; n <= doc.numPages; n += 1) {
    if (cancelled()) return;
    if (texts[n - 1]) continue;
    texts[n - 1] = await pageText(doc, n);
    if (!cancelled() && n < doc.numPages && (n === 1 || n % TEXT_BATCH === 0)) onBatch({ doc, texts: [...texts], done: false });
  }
  if (!cancelled()) onBatch({ doc, texts: [...texts], done: true });
}

/** 文档身份(导航序号按「文档 + 查询词」记,换来源回到未定位)。 */
const DOC_IDS = new WeakMap<PdfjsDocument, number>();
let docSeq = 0;
function docIdOf(doc: PdfjsDocument): number {
  let id = DOC_IDS.get(doc);
  if (id === undefined) {
    docSeq += 1;
    id = docSeq;
    DOC_IDS.set(doc, id);
  }
  return id;
}

interface HitCache {
  doc: PdfjsDocument | null;
  query: string;
  /** `pages[i]` = 第 i+1 页的命中;未算为 undefined。 */
  pages: (readonly PdfFindHit[] | undefined)[];
}

/**
 * 命中按 (页, 查询词) 缓存:新取到文字的页才查,已查过的页不重查(逐页取字时不再每批把全文重搜一遍);
 * 换文档或查询词清空缓存。
 */
function useIncrementalHits(texts: TextsState | null, query: string, active: boolean): readonly PdfFindHit[] {
  const cache = useRef<HitCache>({ doc: null, query: "", pages: [] });
  return useMemo(() => {
    if (!active || !texts) return NO_HITS;
    if (cache.current.doc !== texts.doc || cache.current.query !== query) cache.current = { doc: texts.doc, query, pages: [] };
    const pages = cache.current.pages;
    texts.texts.forEach((text, index) => {
      if (text && !pages[index]) pages[index] = findInPage(text, index + 1, query);
    });
    return pages.flatMap((hits) => hits ?? []);
  }, [texts, query, active]);
}

/** 有查询词时才去取文字;取到的文字按文档缓存,换查询词不重取。 */
function usePageTexts(doc: PdfjsDocument | null, active: boolean): TextsState | null {
  const [state, setState] = useState<TextsState | null>(null);
  const cache = useRef<TextsState | null>(null);
  useEffect(() => {
    if (!doc || !active) return;
    let cancelled = false;
    const start = cache.current?.doc === doc ? cache.current.texts : [];
    void extractTexts(doc, start, () => cancelled, (next) => {
      cache.current = next;
      setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [doc, active]);
  return state?.doc === doc ? state : null;
}

interface NavState {
  key: string;
  index: number;
  revealed: boolean;
  seq: number;
}

export interface PdfFindOptions {
  doc: PdfjsDocument | null;
  enabled: boolean;
  initialQuery?: string;
  /** 跳到某处命中时翻到它所在的页。 */
  onNavigate: (page: number) => void;
}

export interface PdfFind {
  open: boolean;
  setOpen: (open: boolean) => void;
  query: string;
  setQuery: (query: string) => void;
  total: number;
  index: number;
  revealed: boolean;
  /** 每次跳转递增(文本层据此把当前处滚进视野)。 */
  revealSeq: number;
  /** 还在逐页取文字。 */
  searching: boolean;
  step: (direction: 1 | -1) => void;
  /** 某页的命中(稳定引用)。 */
  pageHits: (page: number) => readonly PdfPageHit[];
}

function groupByPage(hits: readonly PdfFindHit[]): Map<number, PdfPageHit[]> {
  const map = new Map<number, PdfPageHit[]>();
  hits.forEach((hit, index) => {
    const list = map.get(hit.page) ?? [];
    list.push({ index, segments: hit.segments });
    map.set(hit.page, list);
  });
  return map;
}

/**
 * 查询词与打开状态;`initialQuery` 变化时换成新词、打开查找栏并在找到后自动定位第 1 处。
 * `revealId` 标识每一次带入请求:同一批更新里连换两次词时 `autoReveal` 一直是 true,靠它区分是哪一次。
 */
function useQueryState(initialQuery: string | undefined) {
  const [state, setState] = useState({ seed: initialQuery, query: initialQuery ?? "", open: Boolean(initialQuery), autoReveal: Boolean(initialQuery), revealId: 0 });
  if (state.seed !== initialQuery) {
    const next = { seed: initialQuery, query: initialQuery ?? "", open: Boolean(initialQuery) || state.open, autoReveal: Boolean(initialQuery), revealId: state.revealId + 1 };
    setState(next);
    return { ...next, setState };
  }
  return { ...state, setState };
}

/** 上一个 / 下一个:序号按 `key`(文档 + 查询词)记,换词、换文档回到未定位;跳转时翻到命中所在页。 */
function useFindNavigation(hits: readonly PdfFindHit[], key: string, onNavigate: (page: number) => void) {
  const [nav, setNav] = useState<NavState>({ key: "", index: 0, revealed: false, seq: 0 });
  const current = nav.key === key ? nav : { key, index: 0, revealed: false, seq: nav.seq };
  const latest = useRef({ hits, current, onNavigate });
  useEffect(() => {
    latest.current = { hits, current, onNavigate };
  });
  // 读 latest,引用稳定:可放进副作用的依赖
  const step = useCallback((direction: 1 | -1) => {
    const { hits: list, current: from, onNavigate: navigate } = latest.current;
    if (list.length === 0) return;
    const index = stepMatch(from.index, list.length, direction, from.revealed);
    setNav({ key: from.key, index, revealed: true, seq: from.seq + 1 });
    const hit = list[index];
    if (hit) navigate(hit.page);
  }, []);
  return { current, step };
}

/**
 * 查找:逐页取文字(按需、按文档缓存)、找命中、上一个 / 下一个循环。命中随取文字逐页增加,序号不变;
 * 换查询词回到未定位。`initialQuery` 找到第 1 处后自动定位。
 */
export function usePdfFind({ doc, enabled, initialQuery, onNavigate }: PdfFindOptions): PdfFind {
  const { query, open, autoReveal, revealId, setState } = useQueryState(enabled ? initialQuery : undefined);
  const deferred = useDeferredValue(query);
  const hasQuery = enabled && compactText(deferred).text !== "";
  const texts = usePageTexts(doc, hasQuery);
  const hits = useIncrementalHits(texts, deferred, hasQuery);
  const byPage = useMemo(() => groupByPage(hits), [hits]);
  const { current, step } = useFindNavigation(hits, hasQuery && doc ? `${docIdOf(doc)}\u0000${deferred}` : "", onNavigate);
  // 命中须是当前查询词的:换词后延迟值追上之前,手里还是上一个词的命中
  const ready = hits.length > 0 && deferred === query;
  // 每次带入请求只定位一次:按请求标识记下已处理的那一次。严格模式重跑副作用时 autoReveal 还没落成 false,
  // 同一批更新里又带入新词时 autoReveal 也一直是 true —— 前者挡住,后者照常定位
  const consumedReveal = useRef<number | null>(null);
  useEffect(() => {
    if (!autoReveal || !ready || consumedReveal.current === revealId) return;
    consumedReveal.current = revealId;
    setState((value) => (value.revealId === revealId ? { ...value, autoReveal: false } : value));
    step(1);
  }, [autoReveal, ready, revealId, setState, step]);
  return {
    open,
    setOpen: (next) => setState((value) => ({ ...value, open: next })),
    query,
    setQuery: (next) => setState((value) => ({ ...value, query: next, autoReveal: false })),
    total: hits.length,
    index: current.index,
    revealed: current.revealed,
    revealSeq: current.seq,
    searching: hasQuery && texts?.done !== true,
    step,
    pageHits: (page) => byPage.get(page) ?? NO_PAGE_HITS,
  };
}
