/**
 * AttachmentField 的纯函数:大小格式化与选择文件时的前置校验(类型 / 大小 / 数量)。
 * 不含任何文案 —— 校验结果是错误码,由组件按 `labels` 渲染。
 */

import { formatFileSize } from "../file-size";

const MB = 1024 * 1024;

export const DEFAULT_ATTACHMENT_MAX_BYTES = 20 * MB;
export const DEFAULT_ATTACHMENT_MAX_COUNT = 10;

/** 附件大小:写法同 `formatFileSize`,取不到大小时写「0 B」。 */
export function formatAttachmentSize(bytes: number): string {
  return formatFileSize(bytes, "0 B");
}

function acceptTokens(accept: string | undefined): string[] {
  return (accept ?? "")
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

function matchesToken(token: string, name: string, mime: string): boolean {
  if (token.startsWith(".")) return name.endsWith(token);
  if (token.endsWith("/*")) return mime.startsWith(token.slice(0, -1));
  return mime === token;
}

/** 与 `<input accept>` 同语法:扩展名(.pdf)、MIME(application/pdf)或通配(image/*)。空 accept 不限制。 */
export function matchesAccept(file: { name: string; type: string }, accept: string | undefined): boolean {
  const tokens = acceptTokens(accept);
  if (!tokens.length) return true;
  const name = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();
  return tokens.some((token) => matchesToken(token, name, mime));
}

export type AttachmentRejection = "tooMany" | "tooLarge" | "typeNotAllowed" | "emptyFile";

export interface AttachmentLimits {
  accept?: string;
  maxBytes: number;
  maxCount: number;
  /** 已有附件 + 正在上传的数量。 */
  occupied: number;
}

export interface AttachmentSelection {
  accepted: File[];
  /** 第一条拒绝原因;全部通过时为 null。 */
  rejection: AttachmentRejection | null;
}

/** 单个文件的问题:类型不符、空文件、超过大小;合规返回 null。 */
function fileRejection(file: File, limits: AttachmentLimits): AttachmentRejection | null {
  if (!matchesAccept(file, limits.accept)) return "typeNotAllowed";
  if (file.size === 0) return "emptyFile";
  return file.size > limits.maxBytes ? "tooLarge" : null;
}

/**
 * 逐个按类型、空文件、大小筛掉不合规的文件;合规的按选择顺序收下,直到剩余名额用完,
 * 超出名额的其余文件不上传、报 `tooMany`。`rejection` 是按选择顺序遇到的第一条原因。
 */
export function selectAttachments(files: readonly File[], limits: AttachmentLimits): AttachmentSelection {
  const remaining = Math.max(0, limits.maxCount - limits.occupied);
  let rejection: AttachmentRejection | null = null;
  const accepted: File[] = [];
  for (const file of files) {
    const problem = fileRejection(file, limits) ?? (accepted.length < remaining ? null : "tooMany");
    if (problem) rejection ??= problem;
    else accepted.push(file);
  }
  return { accepted, rejection };
}
