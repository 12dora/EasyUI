// easyui-doctor 的路径通配:pnpm-workspace.yaml 的 packages 展开,以及 .dockerignore 规则匹配共用的 glob → 正则。
// 只读注入的 fs(见 doctor-core.mjs 的 FsLike),路径都是相对工作区根的 POSIX 路径。
import path from "node:path";
import { SKIP_DIRS, joinPath, listDirNames } from "./doctor-util.mjs";

/** `**` 向下展开的最大层数。 */
const MAX_GLOB_DEPTH = 6;

/** 规则路径归一:去掉开头的 `./`、`/` 与结尾的 `/`;空规则返回 ""。 */
export function normalizeGlob(pattern) {
  const cleaned = path.posix.normalize(pattern.trim()).replace(/^\/+/, "").replace(/\/+$/, "");
  return cleaned === "." ? "" : cleaned;
}

/** glob → 整段匹配的正则:`**` 跨任意层目录(含零层),`*` 不跨 `/`,`?` 是单个字符。 */
export function globRegExp(pattern) {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];
    if (char === "*" && pattern[index + 1] === "*") {
      const slash = pattern[index + 2] === "/";
      source += slash ? "(?:.*/)?" : ".*";
      index += slash ? 2 : 1;
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else source += (char ?? "").replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

/** dir 自身加它下面的目录(跳过依赖 / 构建产物目录),最多 MAX_GLOB_DEPTH 层。 */
function selfAndDescendants(fs, dir, depth = 0) {
  if (depth >= MAX_GLOB_DEPTH) return [dir];
  const children = listDirNames(fs, dir).filter((name) => !SKIP_DIRS.has(name));
  return [dir, ...children.flatMap((name) => selfAndDescendants(fs, joinPath(dir, name), depth + 1))];
}

function expandSegments(fs, dir, segments) {
  const [head, ...rest] = segments;
  if (head === undefined) return [dir];
  if (head === "**") return selfAndDescendants(fs, dir).flatMap((next) => expandSegments(fs, next, rest));
  if (!/[*?]/.test(head)) {
    const next = joinPath(dir, head);
    return fs.exists(next) ? expandSegments(fs, next, rest) : [];
  }
  const re = globRegExp(head);
  return listDirNames(fs, dir)
    .filter((name) => !SKIP_DIRS.has(name) && re.test(name))
    .flatMap((name) => expandSegments(fs, joinPath(dir, name), rest));
}

/**
 * pnpm-workspace.yaml 的 packages → 存在的目录。与 pnpm 一致:先并上所有正向模式,
 * 再去掉匹配任一 `!` 模式的目录;`**` 跨层展开(有上限,跳过 node_modules 等)。
 */
export function expandWorkspaceGlobs(fs, patterns) {
  const positive = patterns.filter((pattern) => !pattern.startsWith("!")).map(normalizeGlob);
  const negative = patterns.filter((pattern) => pattern.startsWith("!")).map((pattern) => globRegExp(normalizeGlob(pattern.slice(1))));
  const dirs = positive.flatMap((pattern) => {
    if (pattern === "") return ["."];
    const whole = globRegExp(pattern);
    return expandSegments(fs, ".", pattern.split("/")).filter((dir) => whole.test(dir));
  });
  return [...new Set(dirs)].filter((dir) => !negative.some((re) => re.test(dir)));
}
