/**
 * 带语言前缀的站内链接(`/app/x` → `/zh-CN/app/x`)。
 *
 * 纯函数,不依赖路由。语言段**区分大小写**(`/ZH-cn` 不是 `zh-CN`),与 Next 动态段 `[locale]` 的匹配一致。
 * 站外链接(`https:`、`mailto:`、`//host`)、纯 `#hash` / `?query` 与相对路径一律原样返回。
 */

export interface LocaleHrefOptions {
  /** 站点支持的全部语言。给了它,路径里已有的"别的语言"前缀会被**替换**而不是叠加。 */
  locales?: readonly string[];
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** 只有以单个 `/` 开头的站内绝对路径才需要处理。 */
function isInternalPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !SCHEME.test(path);
}

/** 把 `path?query#hash` 切成路径部分和其后的尾巴(尾巴原样保留)。 */
function splitSuffix(path: string): { pathname: string; suffix: string } {
  const cut = path.search(/[?#]/);
  return cut === -1 ? { pathname: path, suffix: "" } : { pathname: path.slice(0, cut), suffix: path.slice(cut) };
}

function firstSegment(pathname: string): string {
  return /^\/([^/]*)/.exec(pathname)?.[1] ?? "";
}

/** `/en/app` → `{ locale: "en", path: "/app" }`;`/en` 与 `/en/` 的 path 都是 `/`;没有已知语言段则 `locale: null`。 */
export function stripLocale(
  pathname: string,
  locales: readonly string[],
): { locale: string | null; path: string } {
  const segment = firstSegment(pathname);
  if (segment === "" || !locales.includes(segment)) return { locale: null, path: pathname };
  const rest = pathname.slice(segment.length + 1);
  if (rest === "") return { locale: segment, path: "/" };
  return { locale: segment, path: rest.startsWith("/") ? rest : `/${rest}` };
}

/**
 * 给站内路径加语言前缀。
 *
 * `"/app/x?y=1#z"` → `"/zh-CN/app/x?y=1#z"`;`"/"` → `"/zh-CN"`;已带该语言前缀则不变;
 * 传了 `options.locales` 且路径带的是另一个已知语言,则替换该段。
 */
export function localeHref(locale: string, path: string, options?: LocaleHrefOptions): string {
  if (locale === "" || !isInternalPath(path)) return path;
  const { pathname, suffix } = splitSuffix(path);
  const segment = firstSegment(pathname);
  if (segment === locale) return path;
  const rest = options?.locales?.includes(segment) ? pathname.slice(segment.length + 1) : pathname;
  // 站点根 `/` 去掉斜杠(`/zh-CN`),其余保留末尾斜杠
  return `/${locale}${pathname === "/" ? "" : rest}${suffix}`;
}

/** 切换语言:保留语言段之后的路径、query 与 hash;当前没有语言前缀则补上。 */
export function switchLocaleHref(href: string, nextLocale: string, locales: readonly string[]): string {
  return localeHref(nextLocale, href, { locales });
}

/** 固定语言的 `localeHref`,给导航项 / 链接渲染器直接用。 */
export function createLocaleHref(locale: string, options?: LocaleHrefOptions): (path: string) => string {
  return (path) => localeHref(locale, path, options);
}
