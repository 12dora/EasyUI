/**
 * Strict scheme detection on the RAW destination string — no decoding.
 *
 * Renderers differ in what they decode (character references, percent
 * escapes, control characters), so instead of guessing their decoding we
 * refuse anything a decoder could turn into a different scheme: an `&`, `%`,
 * whitespace or control character before the first `:` / `/` / `?` / `#`
 * makes the destination undecidable. What passes is stored exactly as parsed.
 */

/** Returned for a destination whose scheme could change under decoding: never on any allow-list. */
export const UNDECIDABLE_SCHEME = "undecidable:";

const DELIMITERS = new Set([":", "/", "?", "#"]);
const SCHEME_NAME = /^[a-z][a-z0-9+.-]*$/;

/** ASCII whitespace / control character (incl. DEL). */
export function isControlOrSpace(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code <= 0x20 || code === 0x7f;
}

function isAmbiguous(ch: string): boolean {
  return ch === "&" || ch === "%" || isControlOrSpace(ch);
}

/**
 * Lower-cased scheme with colon (`"https:"`), `null` for a relative reference
 * (no `:` before the first `/`, `?` or `#`), or {@link UNDECIDABLE_SCHEME}.
 */
export function schemeOf(raw: string): string | null {
  const url = raw.trim();
  let end = 0;
  while (end < url.length && !DELIMITERS.has(url[end] ?? "")) {
    if (isAmbiguous(url[end] ?? "")) return UNDECIDABLE_SCHEME;
    end += 1;
  }
  if (url[end] !== ":") return null;
  const name = url.slice(0, end).toLowerCase();
  return SCHEME_NAME.test(name) ? `${name}:` : null;
}
