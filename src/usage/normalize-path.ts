/**
 * 运营数据(页面停留)上报用的路径模板化:把已提交的 pathname 归一成路由模板,不依赖 React / 路由库。
 * 与服务端 ingest 的清洗口径一致(服务端仍会再清洗一遍):去 query / hash、去语言前缀、合并 `//`、
 * 去尾 `/`、UUID / 纯数字 / 长十六进制段改写为 `[id]`。
 */

const LOCALE_SEGMENT = /^[a-z]{2}(-[A-Z]{2})?$/;
const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGIT_SEGMENT = /^\d+$/;
const LONG_HEX_SEGMENT = /^[0-9a-f]{16,}$/i;

/** 服务端 `path` 列宽(varchar(240));超长按段截断。 */
export const USAGE_PATH_MAX = 240;

function templateSegment(segment: string): string {
  if (UUID_SEGMENT.test(segment) || DIGIT_SEGMENT.test(segment) || LONG_HEX_SEGMENT.test(segment)) return "[id]";
  return segment;
}

function truncateAtSegment(path: string): string {
  if (path.length <= USAGE_PATH_MAX) return path;
  const cut = path.slice(0, USAGE_PATH_MAX + 1);
  const boundary = cut.lastIndexOf("/");
  return boundary > 0 ? cut.slice(0, boundary) : path.slice(0, USAGE_PATH_MAX);
}

/** 完整 URL 只取 pathname 部分;只有源(`https://host`、`https://host?x=1`、`https://host#a`)= 根路径。 */
function stripOrigin(input: string): string {
  const scheme = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i.exec(input);
  if (!scheme) return input;
  const rest = input.slice(scheme[0].length);
  return rest === "" || rest.startsWith("?") || rest.startsWith("#") ? "/" : rest;
}

/** 去掉开头的语言前缀段(原地)。 */
function dropLocale(segments: string[]): string[] {
  if (segments.length > 0 && LOCALE_SEGMENT.test(segments[0] ?? "")) segments.shift();
  return segments;
}

/**
 * 默认的路径模板化:`/zh-CN/app/contracts/123?tab=log` → `/app/contracts/[id]`。
 * 空串、不以 `/` 开头(相对路径、完整 URL 之外的杂项)返回 `null`,表示这一次不计。
 * 完整 URL(`https://…`)只取 pathname 部分。
 */
export function normalizeUsagePath(pathname: string): string | null {
  if (typeof pathname !== "string") return null;
  const path = stripOrigin(pathname.trim()).split(/[?#]/, 1)[0] ?? "";
  if (!path.startsWith("/")) return null;
  const segments = dropLocale(path.split("/").filter((segment) => segment !== ""));
  return truncateAtSegment(`/${segments.map(templateSegment).join("/")}`);
}
