"use client";

import { useRef, useState } from "react";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { Button } from "../primitives/button";
import { CopyButton } from "../primitives/copy-button";
import { Dialog } from "../primitives/dialog";
import { useDefaultLabels } from "../use-default-labels";
import { DOWNLOAD_LINK_LABEL_CATALOG, type DownloadLinkLabels } from "./export-labels";
import { partId } from "../primitives/test-id";
import { usePublicZone } from "../public-zone/context";

export interface DownloadLinkDialogProps {
  /** 服务端签名下载地址;`null` 时关闭。 */
  url: string | null;
  onClose: () => void;
  /** 文件名,显示在说明下方;不给不显示。 */
  filename?: string;
  /**
   * 用系统浏览器打开:宿主注入容器自己的外部打开接口(如 `@easy-enterprise/ui/dingtalk` 的 `openExternalBrowser`)。
   * 给了 → 主按钮「在浏览器中打开」调用它;不给 → 主按钮是新窗口打开的普通链接「打开链接」。
   */
  openExternal?: (url: string) => void;
  labels?: Partial<DownloadLinkLabels>;
  locale?: UiLocale;
  /** 对话框入场 / 退场动效,同 Dialog。 */
  motion?: MotionProp;
  /** 根(同 Dialog);链接框 `-url`,复制 `-copy`,打开 `-open`,对话框其余部件同 Dialog。 */
  testId?: string;
}

interface OpenActionProps {
  url: string;
  openExternal?: (url: string) => void;
  labels: DownloadLinkLabels;
  testId?: string;
}

function OpenAction({ url, openExternal, labels, testId }: OpenActionProps) {
  if (openExternal) {
    return (
      <Button variant="primary" onClick={() => openExternal(url)} testId={partId(testId, "open")}>
        {labels.openExternal}
      </Button>
    );
  }
  return (
    <Button variant="primary" href={url} target="_blank" rel="noopener noreferrer" testId={partId(testId, "open")}>
      {labels.openLink}
    </Button>
  );
}

/**
 * `triggerBrowserDownload` 返回 `"unsupported"`(移动端钉钉 / 微信 / 飞书内置 WebView 等)时的标准兜底:
 * 展示服务端签名链接,可复制,或交给系统浏览器打开。不直接依赖任何容器 SDK,外部打开经 `openExternal` 注入。
 * 外网模式(`PublicZoneProvider zone="public"`)不渲染(不露出文件地址)。
 */
export function DownloadLinkDialog({ url, onClose, filename, openExternal, labels: labelsProp, locale, motion, testId }: DownloadLinkDialogProps) {
  const labels = useDefaultLabels(DOWNLOAD_LINK_LABEL_CATALOG, labelsProp, locale);
  const hidden = usePublicZone();
  const inputRef = useRef<HTMLInputElement>(null);
  // 关闭(url → null)后退场动画期间仍显示上一个链接,不闪空
  const [shown, setShown] = useState(url);
  if (url !== null && url !== shown) setShown(url);
  if (hidden) return null;
  const footer = shown ? (
    <>
      <CopyButton text={shown} variant="outline" size="md" labels={{ copy: labels.copyLink }} locale={locale} testId={partId(testId, "copy")} />
      <OpenAction url={shown} openExternal={openExternal} labels={labels} testId={testId} />
    </>
  ) : null;
  return (
    <Dialog open={url !== null} onClose={onClose} title={labels.title} size="sm" locale={locale} motion={motion} initialFocusRef={inputRef} footer={footer} testId={testId}>
      <p className="text-body text-ink-soft">{labels.hint}</p>
      {filename ? (
        <p className="mt-2 break-all text-body font-medium text-ink" data-test-id={partId(testId, "filename")}>
          {filename}
        </p>
      ) : null}
      <input
        ref={inputRef}
        readOnly
        value={shown ?? ""}
        aria-label={labels.linkLabel}
        onFocus={(event) => event.currentTarget.select()}
        className="mt-3 w-full rounded-[var(--radius-control)] border border-hairline bg-paper-subtle px-2 py-1.5 font-mono text-caption text-ink"
        data-test-id={partId(testId, "url")}
      />
    </Dialog>
  );
}
