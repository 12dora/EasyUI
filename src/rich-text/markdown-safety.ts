import type { JSONContent } from "@tiptap/react";
import { schemeOf } from "./url-scheme";

/**
 * URL policy for content that enters the editor from Markdown, HTML paste or
 * an upload result. Anything outside the policy is dropped before it can be
 * re-emitted on save: links lose the mark (text stays), images become their
 * alt text. The judgement is made on the raw string (see `url-scheme.ts`) and
 * kept URLs are stored exactly as parsed.
 */

/** 链接允许的协议(唯一属主):`isAllowedLinkHref` 与 markdown-io 的绝对网址判断都读这里。 */
export const LINK_PROTOCOLS: readonly string[] = ["http:", "https:", "mailto:"];
const IMAGE_PROTOCOLS = ["http:", "https:"];

/** Links: http(s), mailto, or a scheme-less relative reference (`/path`, `#id`, `../a`). */
export function isAllowedLinkHref(href: unknown): href is string {
  if (typeof href !== "string" || href.trim() === "") return false;
  const scheme = schemeOf(href);
  return scheme === null || LINK_PROTOCOLS.includes(scheme);
}

const DISPLAY_IMAGE_PROTOCOLS = ["http:", "https:", "data:", "blob:"];

/** Sources a browser may load directly in an `<img>` (stored schemes like `attachment:` need resolving first). */
export function isDisplayableImageSrc(src: unknown): src is string {
  if (typeof src !== "string" || src.trim() === "") return false;
  const scheme = schemeOf(src);
  return scheme !== null && DISPLAY_IMAGE_PROTOCOLS.includes(scheme);
}

/** Images: http(s) or one of the host-approved schemes (e.g. `attachment:`). Relative sources are refused. */
export function isAllowedImageSrc(src: unknown, allowedSchemes: readonly string[] = []): src is string {
  if (typeof src !== "string" || src.trim() === "") return false;
  const scheme = schemeOf(src);
  if (scheme === null) return false;
  if (IMAGE_PROTOCOLS.includes(scheme)) return true;
  return allowedSchemes.some((allowed) => allowed.toLowerCase() === scheme);
}

export interface ContentPolicy {
  allowedImageSchemes: readonly string[];
}

type MarkJSON = NonNullable<JSONContent["marks"]>[number];

function isSafeMark(mark: MarkJSON): boolean {
  return mark.type !== "link" || isAllowedLinkHref(mark.attrs?.href);
}

function stripUnsafeLinks(node: JSONContent): JSONContent {
  if (!node.marks?.some((mark) => mark.type === "link")) return node;
  return { ...node, marks: node.marks.filter(isSafeMark) };
}

function altOf(node: JSONContent): string {
  const alt: unknown = node.attrs?.alt;
  return typeof alt === "string" ? alt.trim() : "";
}

/** Replacement for a refused image: inline → alt text, block → paragraph of alt text (or nothing). */
function refusedImage(node: JSONContent, inline: boolean): JSONContent[] {
  const alt = altOf(node);
  if (!alt) return [];
  const text: JSONContent = { type: "text", text: alt };
  return inline ? [text] : [{ type: "paragraph", content: [text] }];
}

/** 内容是行内节点的文本块(段落、标题):图片在它们里面是行内,markdown-io 也据此把图片拆成块。唯一属主。 */
export function isInlineTextblock(node: JSONContent): boolean {
  return node.type === "paragraph" || node.type === "heading";
}

function sanitizeNode(node: JSONContent, policy: ContentPolicy, inline: boolean): JSONContent[] {
  if (node.type === "image") {
    return isAllowedImageSrc(node.attrs?.src, policy.allowedImageSchemes) ? [node] : refusedImage(node, inline);
  }
  if (node.type === "text") return [stripUnsafeLinks(node)];
  if (!node.content) return [node];
  const childInline = isInlineTextblock(node);
  return [{ ...node, content: node.content.flatMap((child) => sanitizeNode(child, policy, childInline)) }];
}

/** Applies the URL policy to a parsed document. Run before image-block normalization. */
export function sanitizeDoc(doc: JSONContent, policy: ContentPolicy): JSONContent {
  if (!doc.content) return doc;
  return { ...doc, content: doc.content.flatMap((child) => sanitizeNode(child, policy, false)) };
}
