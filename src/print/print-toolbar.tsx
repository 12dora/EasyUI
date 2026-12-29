"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { Icon } from "../icons/icon";
import { Button } from "../primitives/button";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { PRINT_LABEL_CATALOG, type PrintLabels } from "./print-labels";
import { closePrintPage } from "./print-ready";
import type { PrintStatus } from "./print-status";
import { usePrintAction, usePrintStatus } from "./use-print-document";

export interface PrintToolbarBack {
  href: string;
  /** 链接的读屏名称(如「返回证书列表」);缺省用 `labels.back`。可见文字始终是 `labels.back`。 */
  label?: string;
}

export interface PrintToolbarProps {
  title: string;
  /** 内容就绪前「打印」不可用。 */
  ready: boolean;
  /**
   * 工具栏 `${testId}-toolbar`;打印 `${testId}-print`、关闭 `${testId}-close`、返回 `${testId}-back`、
   * 打印状态提示 `${testId}-print-status`(等待必需内容 / 被拦下时出现)。
   */
  testId: string;
  labels?: Partial<PrintLabels>;
  locale?: UiLocale;
  /** 给了就渲染「返回」链接(站内打印页);不给则渲染「关闭」(新窗口打开的打印页)。 */
  back?: PrintToolbarBack;
  /** 不给 `back` 时是否渲染「关闭」,默认 true。 */
  close?: boolean;
  /**
   * 「关闭」的替换动作(WebView 自己的关页接口,如钉钉 `dd.closePage`)。
   * 缺省 `closePrintPage`:关窗口 → 后退 → 跳 `closeHref`。
   */
  onClose?: () => void;
  /** 缺省关闭动作关不掉、也没有历史可后退时跳转的地址(如列表页)。 */
  closeHref?: string;
  /**
   * 「打印」前要等落定的纸面。缺省:工具栏所在 PrintDocument 的纸面;独立使用时为整页。
   * 等待期间重复点击只打印一次。
   */
  sheetRef?: RefObject<HTMLElement | null>;
  /** 替换整套打印动作(不再等待、不去重)。 */
  onPrint?: () => void;
  /** 「打印」左侧的额外操作。 */
  extra?: ReactNode;
}

function BackLink({ back, text, testId }: { back: PrintToolbarBack; text: string; testId: string }) {
  return (
    <Button href={back.href} variant="ghost" size="sm" aria-label={back.label ?? text} testId={`${testId}-back`}>
      <Icon glyph="chevronLeft" />
      {text}
    </Button>
  );
}

/** 「打印」旁的状态提示:等待必需内容 / 被拦下;空闲时不占位。 */
function PrintStatusText({ status, labels, testId }: { status: PrintStatus; labels: PrintLabels; testId: string }) {
  if (status.kind === "idle") return null;
  const blocked = status.kind === "blocked";
  return (
    <span
      role={blocked ? "alert" : "status"}
      className={`shrink truncate text-caption ${blocked ? "text-signal-ink" : "text-ink-soft"}`}
      data-reason={blocked ? status.reason : undefined}
      data-test-id={`${testId}-print-status`}
    >
      {blocked ? labels.printBlocked : labels.printPending}
    </span>
  );
}

/**
 * 打印页顶部细工具栏:屏幕上吸顶,打印时整条隐藏(`data-print-hide`)。
 * 左「返回」(可选)· 中 标题 · 右「关闭」/ 额外操作 / 打印状态提示 /「打印」。
 * 打印被必需内容(如水印)拦着时,「打印」旁提示「加载中」或「未就绪」;内容恢复后提示自动消失。
 */
export function PrintToolbar({ title, ready, testId, labels: labelsProp, locale, back, close = true, onClose, closeHref, sheetRef, onPrint, extra }: PrintToolbarProps) {
  const labels = useDefaultLabels(PRINT_LABEL_CATALOG, labelsProp, locale);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const printAction = usePrintAction(rootRef, sheetRef);
  const status = usePrintStatus(rootRef, sheetRef);
  const closeAction = onClose ?? (() => closePrintPage({ fallbackHref: closeHref }));
  return (
    <div
      ref={rootRef}
      role="toolbar"
      aria-label={labels.toolbarLabel}
      className="sticky top-0 z-10 border-b border-hairline bg-paper/95 backdrop-blur"
      data-print-hide=""
      data-part="print-toolbar"
      data-test-id={`${testId}-toolbar`}
    >
      <div className="mx-auto flex h-12 max-w-6xl items-center gap-3 px-6 max-md:px-4">
        {back ? <BackLink back={back} text={labels.back} testId={testId} /> : null}
        <span className="min-w-0 flex-1 truncate text-body font-medium text-ink" title={title}>
          {title}
        </span>
        {!back && close ? (
          <Button variant="outline" size="sm" onClick={closeAction} testId={`${testId}-close`}>
            {labels.close}
          </Button>
        ) : null}
        {extra}
        <PrintStatusText status={status} labels={labels} testId={testId} />
        <Button variant="primary" size="sm" disabled={!ready} onClick={onPrint ?? printAction} testId={`${testId}-print`}>
          <Icon glyph="printer" />
          {labels.print}
        </Button>
      </div>
    </div>
  );
}
