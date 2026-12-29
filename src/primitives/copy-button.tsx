"use client";

import type { UiLocale } from "../label-locale";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../icons/icon";
import { useDefaultLabels } from "../use-default-labels";
import { Button, type ButtonProps, type ButtonSize } from "./button";
import { COPY_BUTTON_LABEL_CATALOG, type CopyButtonLabels } from "./copy-button-labels";
import { useCopyText, type CopyFallback } from "./use-copy-text";

export type { CopyButtonLabels } from "./copy-button-labels";

export interface CopyButtonProps {
  /** 要复制的文本;函数形式在点击时才取值(可异步)。 */
  text: string | (() => string | Promise<string>);
  labels?: CopyButtonLabels;
  locale?: UiLocale;
  size?: ButtonSize;
  variant?: ButtonProps["variant"];
  /** 只显示图标(读屏名取 `labels.copy`)。默认 false。 */
  iconOnly?: boolean;
  /** 成功态保持时长,默认 1500ms。 */
  resetMs?: number;
  onCopied?: (text: string) => void;
  /** 失败回调;与 `fallback` 无关,总会调用。 */
  onError?: () => void;
  /** 剪贴板与 execCommand 都失败时的兜底,默认 `"select"`(弹出已选中的文本框);`"toast"` 错误提示;`"none"` 只回调 `onError`。 */
  fallback?: CopyFallback;
  /** 宿主自带兜底界面,取代内置对话框(仅 `fallback="select"`)。 */
  onUncopyable?: (text: string) => void;
  className?: string;
  testId?: string;
}

async function resolveText(text: CopyButtonProps["text"]): Promise<string> {
  return typeof text === "function" ? text() : text;
}


function useCopiedFlag(resetMs: number): [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = () => {
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), resetMs);
  };
  return [copied, flash];
}

function CopyIcon({ copied }: { copied: boolean }) {
  if (copied) return <Icon glyph="check" size={14} className="text-[rgb(var(--evergreen-ink))]" />;
  return <Icon glyph="copy" size={14} />;
}

/** 复制按钮:成功时图标变勾、文字变「已复制」1.5 秒;失败按 `fallback` 兜底(默认弹出已选中文本供手动复制)。 */
export function CopyButton({
  text,
  labels,
  locale,
  size = "sm",
  variant = "ghost",
  iconOnly = false,
  resetMs = 1500,
  onCopied,
  onError,
  fallback = "select",
  onUncopyable,
  className,
  testId,
}: CopyButtonProps) {
  const l = useDefaultLabels(COPY_BUTTON_LABEL_CATALOG, labels, locale);
  const [copied, flash] = useCopiedFlag(resetMs);
  const { copy, dialog } = useCopyText({ fallback, labels, locale, onUncopyable, testId: testId ? `${testId}-select` : undefined });

  const handleClick = async () => {
    const value = await resolveText(text).catch(() => null);
    if (value === null) return onError?.();
    if (await copy(value)) {
      flash();
      onCopied?.(value);
    } else onError?.();
  };

  const caption = copied ? l.copied : l.copy;
  const icon = <CopyIcon copied={copied} />;
  const shared = {
    type: "button" as const,
    variant,
    size,
    className,
    onClick: () => void handleClick(),
    "data-test-id": testId,
    "data-part": "copy-button",
    "data-copied": copied ? "true" : undefined,
  };
  if (iconOnly) {
    return (
      <>
        <Button {...shared} iconOnly aria-label={caption} title={caption}>
          {icon}
        </Button>
        {dialog}
      </>
    );
  }
  return (
    <>
      <Button {...shared}>
        {icon}
        <span data-part="caption" aria-live="polite">
          {caption}
        </span>
      </Button>
      {dialog}
    </>
  );
}
