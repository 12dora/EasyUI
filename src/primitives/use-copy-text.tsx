"use client";

import type { UiLocale } from "../label-locale";
import { useCallback, useState, type ReactNode } from "react";
import { useDefaultLabels } from "../use-default-labels";
import { toast } from "../toast";
import { COPY_BUTTON_LABEL_CATALOG } from "./copy-button-labels";
import type { CopySelectDialogProps, CopySelectLabels } from "./copy-select-dialog";
import { copyText } from "./copy-text";
import { lazyPart } from "./lazy-part";

// 手动复制对话框(连带 Dialog)只在复制失败时才加载;它是浮层、不占版面,加载期间不渲染占位。
// 对话框分包也加载失败(部署后旧 chunk 404、WebView 断网)时改弹「复制失败」并关掉,下次复制失败再重新加载。
const CopySelectDialog = /* @__PURE__ */ lazyPart<CopySelectDialogProps & { failed: string }>(
  () => import("./copy-select-dialog").then((m) => m.CopySelectDialog),
  {
    fallback: () => null,
    onFailure: (_error, { failed, onClose }) => {
      toast.error(failed);
      onClose();
    },
  },
);

/** 剪贴板与 execCommand 都失败时:`select` 弹已选中文本框(默认),`toast` 弹错误提示,`none` 不提示。 */
export type CopyFallback = "select" | "toast" | "none";

export interface UseCopyTextOptions {
  fallback?: CopyFallback;
  labels?: CopySelectLabels & { failed?: string };
  locale?: UiLocale;
  /** 宿主自带兜底界面:提供时取代内置对话框(仅 `fallback="select"` 生效)。 */
  onUncopyable?: (text: string) => void;
  /** 内置对话框 testId(文本框 `${testId}-text`);不给则不写 test id。 */
  testId?: string;
}

export interface UseCopyTextResult {
  copy: (text: string) => Promise<boolean>;
  /** 渲染到任意位置;仅在内置手动复制对话框打开时非空。 */
  dialog: ReactNode;
}

/** 无按钮场景(表格行、菜单项)的复制:返回 `copy` 与需挂载的 `dialog`。 */
export function useCopyText({ fallback = "select", labels, locale, onUncopyable, testId }: UseCopyTextOptions = {}): UseCopyTextResult {
  const [pending, setPending] = useState<string | null>(null);
  const l = useDefaultLabels(COPY_BUTTON_LABEL_CATALOG, labels, locale);
  const failed = l.failed;

  const copy = useCallback(
    async (text: string) => {
      if (await copyText(text)) return true;
      if (fallback === "toast") toast.error(failed);
      else if (fallback === "select") (onUncopyable ?? setPending)(text);
      return false;
    },
    [fallback, failed, onUncopyable],
  );

  const dialog =
    pending === null ? null : (
      <CopySelectDialog text={pending} onClose={() => setPending(null)} failed={failed} labels={labels} locale={locale} testId={testId} />
    );
  return { copy, dialog };
}
