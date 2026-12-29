"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { cssString, pageCounterCss } from "./print-page-css";
import { autoPrintEnabled, claimPrintStatus, PrintBlockedError, printScope, printWhenReady, waitForUnblocked } from "./print-ready";
import { getPrintStatus, PRINT_STATUS_IDLE, subscribePrintStatus, type PrintStatus } from "./print-status";

const PRINT_DOC_TITLE_VAR = "--print-doc-title";
const PRINT_DOC_PAGES_VAR = "--print-doc-pages";

/**
 * 等纸面落定后打印;被必需部件拦下(如水印分包失败、重试中)时等它恢复再打印,直到打印成功或中止。
 */
function printWhenUnblocked(sheetRef: RefObject<HTMLElement | null>, signal: AbortSignal): Promise<void> {
  return printWhenReady(sheetRef.current, signal).catch((error: unknown) => {
    if (!(error instanceof PrintBlockedError) || signal.aborted) throw error;
    // 拦着的部件可能在页里另一份纸面上:按整页等,否则会立刻放行又被拦,空转
    return waitForUnblocked(printScope(sheetRef.current), signal).then(() => printWhenUnblocked(sheetRef, signal));
  });
}

/**
 * 数据就绪后自动弹一次打印框(每次挂载至多一次;`?autoprint=0` 跳过)。
 * 被必需部件拦下时不放弃:部件恢复(如水印重试后画好)即接着打印。
 *
 * 「已打印」标记在真正打印之后才置位:严格模式会把副作用跑两遍,第一遍在清理时中止
 * (停掉轮询与定时器、不打印),第二遍照常等待并打印,合计一次。
 */
export function useAutoPrint(ready: boolean, sheetRef: RefObject<HTMLElement | null>): void {
  const printed = useRef(false);
  useEffect(() => {
    if (!ready || printed.current || !autoPrintEnabled()) return undefined;
    const controller = new AbortController();
    // 自动打印写的提示归它所在纸面的生命周期:停下(卸载 / 不再就绪)且没有别的持有者时清掉
    const release = claimPrintStatus(sheetRef.current);
    printWhenUnblocked(sheetRef, controller.signal).then(
      () => {
        printed.current = true;
      },
      () => undefined,
    );
    return () => {
      controller.abort();
      release();
    };
  }, [ready, sheetRef]);
}

const serverPrintStatus = () => PRINT_STATUS_IDLE;

const PRINT_DOCUMENT_SELECTOR = '[data-part="print-document"]';
const PRINT_SHEET_SELECTOR = ".eui-print-sheet";

/** 工具栏所在打印文档的纸面;独立使用(宿主自带纸面)时退到整页 `document.body`。 */
function nearestSheet(anchor: HTMLElement | null): HTMLElement | null {
  const sheet = anchor?.closest(PRINT_DOCUMENT_SELECTOR)?.querySelector<HTMLElement>(PRINT_SHEET_SELECTOR);
  return sheet ?? (typeof document === "undefined" ? null : document.body);
}

/** 按钮对应的纸面:`sheetRef` 优先,否则最近的打印文档纸面,再否则整页。 */
function resolveSheet(anchorRef: RefObject<HTMLElement | null>, sheetRef?: RefObject<HTMLElement | null>): HTMLElement | null {
  return sheetRef?.current ?? nearestSheet(anchorRef.current);
}

/** 按钮对应纸面的打印状态(等待必需部件 / 被拦下,见 `print-status.ts`);服务端恒为 `idle`。 */
export function usePrintStatus(anchorRef: RefObject<HTMLElement | null>, sheetRef?: RefObject<HTMLElement | null>): PrintStatus {
  const read = useCallback(() => getPrintStatus(resolveSheet(anchorRef, sheetRef)), [anchorRef, sheetRef]);
  return useSyncExternalStore(subscribePrintStatus, read, serverPrintStatus);
}

/**
 * 「打印」按钮的动作:等 `sheetRef` 指向的纸面(缺省:最近的打印文档纸面,否则整页)落定后打印。
 * 等待期间重复点击(及同一纸面的自动打印)并入同一次;卸载时退出在途等待,并释放本按钮发起过打印的
 * 纸面的提示(同一纸面别的工具栏 / 自动打印还在时保留)。`anchorRef` 指向按钮所在的元素。
 */
export function usePrintAction(anchorRef: RefObject<HTMLElement | null>, sheetRef?: RefObject<HTMLElement | null>): () => void {
  const controllerRef = useRef<AbortController | null>(null);
  // 按点击时实际打印的纸面登记,不按挂载时猜的纸面:外部工具栏挂载时 sheetRef 可能还没就位
  const claimsRef = useRef(new Map<HTMLElement | null, () => void>());
  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const claims = claimsRef.current;
    return () => {
      controller.abort();
      for (const release of claims.values()) release();
      claims.clear();
    };
  }, []);
  return useCallback(() => {
    const sheet = resolveSheet(anchorRef, sheetRef);
    const claims = claimsRef.current;
    if (!claims.has(sheet)) claims.set(sheet, claimPrintStatus(sheet));
    printWhenReady(sheet, controllerRef.current?.signal).catch(() => undefined);
  }, [anchorRef, sheetRef]);
}

/**
 * 浏览器标题 = 「另存为 PDF」的默认文件名;同时把页眉标题与页码模板写到 :root,
 * 供文档形态具名页(`export-doc` / `export-doc-landscape`)的页边框读取。卸载时全部还原。
 */
export function usePrintDocumentChrome(title: string, pageCounter: string): void {
  useEffect(() => {
    const root = document.documentElement;
    const previous = document.title;
    document.title = title;
    root.style.setProperty(PRINT_DOC_TITLE_VAR, cssString(title));
    root.style.setProperty(PRINT_DOC_PAGES_VAR, pageCounterCss(pageCounter));
    return () => {
      document.title = previous;
      root.style.removeProperty(PRINT_DOC_TITLE_VAR);
      root.style.removeProperty(PRINT_DOC_PAGES_VAR);
    };
  }, [title, pageCounter]);
}
