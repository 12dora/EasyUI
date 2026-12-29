import type {
  JSONContent,
  MarkdownParseHelpers,
  MarkdownParseResult,
  MarkdownRendererHelpers,
  MarkdownToken,
} from "@tiptap/react";
import { isControlOrSpace } from "./url-scheme";

/**
 * Markdown serializers for nodes whose stock renderers emit attribute values
 * verbatim (code fences, link / image destinations, alt text, titles), which
 * lets content break out of its syntax on save.
 */

/** Characters that end or confuse a bare destination (control characters are checked separately). */
const DESTINATION_NEEDS_BRACKETS = /[\s()<>\\]/;

function needsBrackets(url: string): boolean {
  return DESTINATION_NEEDS_BRACKETS.test(url) || Array.from(url).some(isControlOrSpace);
}

/**
 * Link / image destination safe to place inside `( … )`, which the installed
 * parser hands back exactly as stored:
 * - `&` is written `\&`, so CommonMark renderers cannot read a character
 *   reference into it (marked returns the `&` unchanged);
 * - a destination with spaces, control characters, parentheses, angle
 *   brackets or backslashes uses the `<…>` form, escaping only `<`, `>`, `\`
 *   and `&` inside — opaque sources such as `attachment:a b(1)` stay intact;
 * - line breaks cannot appear in either form and are percent-encoded.
 */
export function escapeDestination(url: string): string {
  const singleLine = url.replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  if (!needsBrackets(singleLine)) return singleLine.replace(/&/g, "\\&");
  return `<${singleLine.replace(/[<>\\&]/g, "\\$&")}>`;
}

/** Alt / link-label text safe inside `[ … ]`; line breaks collapse to spaces. Inverse: {@link unescapeLabel}. */
export function escapeLabel(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, " ").replace(/[[\]\\]/g, "\\$&");
}

/** Removes CommonMark backslash escapes (`\\` before ASCII punctuation). */
export function unescapeLabel(text: string): string {
  return text.replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

/** Length of the backtick run starting at `start`. */
function backtickRun(text: string, start: number): number {
  let end = start;
  while (text[end] === "`") end += 1;
  return end - start;
}

/**
 * Index of the last backtick of the code span opened by the run at `start`,
 * or the end of the opening run when it is never closed (then it is literal).
 */
function codeSpanEnd(text: string, start: number): number {
  const size = backtickRun(text, start);
  for (let i = start + size; i < text.length; i += 1) {
    if (text[i] !== "`") continue;
    const run = backtickRun(text, i);
    if (run === size) return i + run - 1;
    i += run - 1;
  }
  return start + size - 1;
}

/**
 * Raw alt text of an image token: the bracket content of `![…](…)`, honouring
 * backslash escapes, code spans (a `]` inside backticks does not close) and
 * nested brackets. `null` when the raw form is unusual.
 */
export function rawImageAlt(raw: string): string | null {
  if (!raw.startsWith("![")) return null;
  let depth = 0;
  for (let i = 2; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "\\") i += 1;
    else if (ch === "`") i = codeSpanEnd(raw, i);
    else if (ch === "[") depth += 1;
    else if (ch === "]") {
      if (depth === 0) return raw.slice(2, i);
      depth -= 1;
    }
  }
  return null;
}

/**
 * Image parser that unescapes alt text exactly as {@link escapeLabel} escaped
 * it (marked leaves `\\` doubled), so alt text is stable across save/reload.
 */
export function parseImageMarkdown(token: MarkdownToken, helpers: MarkdownParseHelpers): MarkdownParseResult {
  const raw = typeof token.raw === "string" ? rawImageAlt(token.raw) : null;
  const alt = raw === null ? String(token.text ?? "") : unescapeLabel(raw);
  return helpers.createNode("image", { src: token.href, title: token.title ?? null, alt });
}

/** ` "title"` suffix (with leading space), or "" when there is no title. */
export function titleSuffix(title: unknown): string {
  if (typeof title !== "string" || title === "") return "";
  return ` "${title.replace(/[\r\n]+/g, " ").replace(/["\\]/g, "\\$&")}"`;
}

/** Backtick fence longer than the longest backtick run in `code` (minimum 3). */
export function codeFence(code: string): string {
  const longest = Math.max(0, ...Array.from(code.matchAll(/`+/g), (match) => match[0].length));
  return "`".repeat(Math.max(3, longest + 1));
}

function attr(node: JSONContent, key: string): string {
  const value: unknown = node.attrs?.[key];
  return typeof value === "string" ? value : "";
}

export function renderCodeBlockMarkdown(node: JSONContent): string {
  const code = (node.content ?? []).map((child) => child.text ?? "").join("");
  const fence = codeFence(code);
  const language = attr(node, "language").replace(/[\s`]/g, "");
  return `${fence}${language}\n${code}\n${fence}`;
}

export function renderImageMarkdown(node: JSONContent): string {
  return `![${escapeLabel(attr(node, "alt"))}](${escapeDestination(attr(node, "src"))}${titleSuffix(node.attrs?.title)})`;
}

/** Link mark: `helpers.renderChildren` yields the (already escaped) label or the serializer's placeholder. */
export function renderLinkMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers): string {
  const label = helpers.renderChildren(node);
  return `[${label}](${escapeDestination(attr(node, "href"))}${titleSuffix(node.attrs?.title)})`;
}
