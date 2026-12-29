"use client";

import { useMemo, type ReactNode } from "react";
import { hasUnsafeUrlShape } from "../errors/scrub";

/** `maxWidth` is opt-in; unset means full-bleed, so the footer tracks the topbar/shell frame. */
export function EnterpriseFooter({ children, maxWidth, testId }: { children: ReactNode; maxWidth?: number; /** 页脚地标的测试标识。 */ testId?: string }) {
  return <footer className="border-t border-hairline bg-paper-deep" data-test-id={testId}><div className="mx-auto flex items-center px-5 py-3 text-caption text-ink-faint" style={{ maxWidth }}>{children}</div></footer>;
}

const FOOTER_LINK_CLASS = "max-w-full [&_a]:text-ink-soft [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-ink";

/**
 * Shared footer renderer used by every host; the backend remains the source of configured content.
 *
 * `bare` 是给「已经有别的容器」的位置用的 —— 具体来说是手机上 `MobileNav` 抽屉底部的页脚槽:
 * 那里再套一个 `<footer>` 会在抽屉的 `role="dialog"` 里嵌出第二个 contentinfo 地标(读屏会把它
 * 当成页面级页脚播报),边框 / 内边距也会跟抽屉自己的分隔线叠成双线。`bare` 去掉地标与外框,
 * 只留文案本身;test id 换成 `-inline` 后缀,这样同一份文案在页面底部与抽屉里能分别断言。
 *
 * 测试标识:外层 `${testId}`(bare 为 `${testId}-inline`),文案 `${testId}-html` / `${testId}-fallback`(bare 同样带 `-inline`)。缺省 `app-footer`。
 */
export function EnterpriseConfiguredFooter({ html, fallback, maxWidth, bare = false, testId = "app-footer" }: { html?: string | null; fallback: ReactNode; maxWidth?: number; bare?: boolean; testId?: string }) {
  const safeHtml = useMemo(() => sanitizeFooterHtml((html ?? "").replaceAll("{year}", String(new Date().getFullYear()))), [html]);
  const suffix = bare ? "-inline" : "";
  const content = safeHtml ? (
    <span className={FOOTER_LINK_CLASS} data-test-id={`${testId}-html${suffix}`} dangerouslySetInnerHTML={{ __html: safeHtml }} />
  ) : (
    <span data-test-id={`${testId}-fallback${suffix}`}>{fallback}</span>
  );
  if (bare) return <div className="min-w-0 text-caption text-ink-faint" data-test-id={`${testId}${suffix}`}>{content}</div>;
  return <EnterpriseFooter maxWidth={maxWidth} testId={testId}>{content}</EnterpriseFooter>;
}

const ALLOWED_TAGS = new Set(["A", "BR", "SPAN", "STRONG", "EM", "B", "I", "SMALL"]);
const ALLOWED_TARGETS = new Set(["_blank", "_self", "_parent", "_top"]);

function sanitizeFooterHtml(html: string): string {
  if (typeof window === "undefined" || !html) return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild; if (!root) return "";
  const output = doc.createElement("div");
  for (const child of Array.from(root.childNodes)) { const safe = sanitizeNode(child, doc); if (safe) output.appendChild(safe); }
  return output.innerHTML;
}

function sanitizeNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.textContent ?? "");
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const source = node as Element; if (!ALLOWED_TAGS.has(source.tagName)) return null;
  const target = doc.createElement(source.tagName.toLowerCase());
  if (source.tagName === "A") copyAnchorAttributes(source, target);
  appendSanitizedChildren(source, target, doc);
  return target;
}

/** 只搬白名单里的链接属性:安全 href、title、合法 target,并强制补上 rel。 */
function copyAnchorAttributes(source: Element, target: Element): void {
  const href = source.getAttribute("href"); if (href && isSafeHref(href)) target.setAttribute("href", href);
  const title = source.getAttribute("title"); if (title) target.setAttribute("title", title);
  const linkTarget = source.getAttribute("target"); if (linkTarget && ALLOWED_TARGETS.has(linkTarget)) target.setAttribute("target", linkTarget);
  target.setAttribute("rel", "noopener noreferrer");
}

/** 递归清洗子节点,被丢弃的节点(返回 null)不挂回去。 */
function appendSanitizedChildren(source: Element, target: Element, doc: Document): void {
  for (const child of Array.from(source.childNodes)) { const safe = sanitizeNode(child, doc); if (safe) target.appendChild(safe); }
}

function isSafeHref(href: string): boolean {
  const value = href.trim();
  if (!value || hasUnsafeUrlShape(value)) return false;
  if (isLocalOrContactHref(value)) return true;
  return isHttpUrl(value);
}

/** 站内路径、锚点、mailto:、tel: 直接放行。 */
function isLocalOrContactHref(value: string): boolean {
  return value.startsWith("/") || value.startsWith("#") || value.startsWith("mailto:") || value.startsWith("tel:");
}

function isHttpUrl(value: string): boolean {
  // 霰弹豁免：此处判「能解析的绝对 http(s) 网址」(页脚外链格式校验);富文本图片默认协议是内容策略里的一档,两边口径不同
  try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:"; } catch { return false; }
}
