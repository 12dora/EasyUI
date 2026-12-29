"use client";

import { useState } from "react";

import { hasUnsafeUrlShape } from "../errors/scrub";

/**
 * 用户头像:avatarUrl 通过安全校验(见 `safeAvatarUrl`)且能加载时渲染图片, 否则展示品牌蓝文字圆圈(取字规则见 `avatarInitials`)。
 * 图片加载失败后同一地址不再重试, 一直显示文字圆圈。
 * 供顶栏身份菜单与权限引导页等共用。
 */

type AvatarSize = "2xs" | "xs" | "sm" | "md" | "lg";

const SIZE_CLASS: Record<AvatarSize, string> = {
  /** 24px:PersonTag 等紧凑人名标签里的头像,单字缩写。 */
  "2xs": "h-6 w-6 text-caption",
  /** 32px:48px 顶栏里的头像(按钮本身 36px 命中区)。 */
  xs: "h-8 w-8 text-caption",
  sm: "h-9 w-9 text-caption",
  md: "h-10 w-10 text-body",
  lg: "h-14 w-14 text-section-title",
};

interface UserAvatarProps {
  readonly name: string;
  readonly avatarUrl?: string | null;
  readonly size?: AvatarSize;
  readonly className?: string;
  readonly testId?: string;
}

const INLINE_IMAGE_PREFIXES = ["data:image/svg+xml;base64,", "data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"] as const;
/** 打包器内联的小 SVG(Vite 等):百分号编码的文本,不是 base64。 */
const INLINE_SVG_TEXT_PREFIXES = ["data:image/svg+xml,", "data:image/svg+xml;utf8,", "data:image/svg+xml;charset=utf-8,"] as const;
const INLINE_IMAGE_BODY = /^[A-Za-z0-9+/=]+$/;
const INLINE_IMAGE_MAX_LENGTH = 16384;
/** 站内路径与打包资源的相对地址:`/`、`./`、`../` 开头(协议相对 `//` 另由形状检查拒绝)。裸相对路径不接受。 */
const SITE_PATH = /^\.{0,2}\//;

function isSafeInlineImage(value: string): boolean {
  if (value.length > INLINE_IMAGE_MAX_LENGTH) return false;
  if (INLINE_SVG_TEXT_PREFIXES.some((item) => value.startsWith(item))) return true;
  const prefix = INLINE_IMAGE_PREFIXES.find((item) => value.startsWith(item));
  return prefix !== undefined && INLINE_IMAGE_BODY.test(value.slice(prefix.length));
}

function isHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname !== "";
  } catch {
    return false;
  }
}

function isSafeAvatarUrl(url: string): boolean {
  if (SITE_PATH.test(url) || url.startsWith("blob:")) return true;
  return url.startsWith("data:") ? isSafeInlineImage(url) : isHttpsUrl(url);
}

/**
 * 头像地址只接受:https 绝对地址、站内路径(`/`、`./`、`../` 开头,不是 `//`)、`blob:`、
 * 不超过 16384 字符的内联图(`data:image/svg+xml|png|jpeg|webp;base64,` 或百分号编码的 SVG)。
 * 其余(`javascript:`、`http:`、`//host`、其它 `data:`、裸相对路径、空串)一律返回 `""`,调用方改显文字头像。
 * 列表行头像与 `EntityAvatar` 共用;地址常来自上游 IdP,不可信,不能直接放进 `src`。
 */
export function safeAvatarUrl(value: string | null | undefined): string {
  const url = value?.trim() ?? "";
  if (!url || hasUnsafeUrlShape(url)) return "";
  return isSafeAvatarUrl(url) ? url : "";
}

export function UserAvatar({ name, avatarUrl, size = "sm", className = "", testId }: UserAvatarProps) {
  const sizeClass = SIZE_CLASS[size];
  const src = safeAvatarUrl(avatarUrl);
  const [failedSrc, setFailedSrc] = useState("");
  if (src && src !== failedSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- 头像来自上游 IdP 任意域名, 不走 next/image 域名白名单
      <img src={src} alt={name} onError={() => setFailedSrc(src)} className={`${sizeClass} shrink-0 rounded-full border border-hairline object-cover ${className}`} data-test-id={testId} />
    );
  }
  return (
    <span
      role="img"
      aria-label={name}
      className={`${sizeClass} flex shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-full bg-action-soft font-semibold text-action-ink ${className}`}
      data-test-id={testId}
    >
      <span aria-hidden="true">{size === "2xs" ? singleInitial(name) : avatarInitials(name)}</span>
    </span>
  );
}

const HAN = /\p{Script=Han}/u;

/** 取字前去掉姓名后的括号备注(「王小明（北区）」→「王小明」),否则会取到备注或括号;整串都是备注时原样返回。 */
function bareName(name: string): string {
  const trimmed = name.trim();
  return trimmed.replace(/\s*[(（].*$/u, "") || trimmed;
}

/**
 * 头像里的字:中文名按企业通讯录惯例取名不取姓 —— 两字名整名(李芳)、三字及以上取后两字(王小明 → 小明、
 * 上官明明 → 明明);西文名取首尾两段的首字母(Ada Lovelace → AL),单词取前两个字母。
 * 按码点切分(`Array.from`),不会切开一个字;绝不加省略号。
 */
export function avatarInitials(name: string): string {
  const trimmed = bareName(name);
  const compact = trimmed.replace(/\s+/g, "");
  if (HAN.test(compact)) {
    const chars = Array.from(compact);
    return chars.length <= 2 ? compact : chars.slice(-2).join("");
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${Array.from(parts[0])[0] ?? ""}${Array.from(parts[parts.length - 1])[0] ?? ""}`.toUpperCase();
  return (Array.from(compact).slice(0, 2).join("") || "ET").toUpperCase();
}

/** 2xs(24px) 头像只能放一个字:中文名取末字(王小明 → 明、李芳 → 芳),其余取首字母大写(Ada Lovelace → A)。 */
function singleInitial(name: string): string {
  const compact = bareName(name).replace(/\s+/g, "");
  const chars = Array.from(compact);
  if (chars.length === 0) return "E";
  return (HAN.test(compact) ? chars[chars.length - 1] : chars[0])!.toUpperCase();
}
