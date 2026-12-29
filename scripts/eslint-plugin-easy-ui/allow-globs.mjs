// 动效门禁规则共用的 `{ allow: string[] }` 白名单:按文件 glob 整文件放行。
//
// 白名单是给"确有历史原因的整文件"留的口子(如迁移中的旧页);单点例外请用行内
// `// eslint-disable-next-line easy-ui/<规则> -- <理由>`,理由必须写,评审时按理由驳回。
import path from "node:path";

/** 规则 options 的 JSON schema 片段:`allow` 文件 glob 列表。 */
export const ALLOW_PROPERTY = {
  allow: {
    type: "array",
    items: { type: "string" },
    uniqueItems: true,
    description: "整文件放行的 glob(相对 eslint cwd,`**` 跨目录,`*` 不跨目录)。",
  },
};

const REGEXP_SPECIALS = /[.+^${}()|[\]\\]/g;

/** glob -> 整串匹配的正则:`**/` 可为空,`/**` 可为空,`*` 不跨 `/`,`?` 单字符。 */
export function globToRegExp(glob) {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const rest = glob.slice(index);
    if (rest.startsWith("**/")) {
      source += "(?:.*/)?";
      index += 2;
    } else if (rest.startsWith("/**")) {
      source += "(?:/.*)?";
      index += 2;
    } else if (rest.startsWith("**")) {
      source += ".*";
      index += 1;
    } else if (rest[0] === "*") source += "[^/]*";
    else if (rest[0] === "?") source += "[^/]";
    else source += rest[0].replace(REGEXP_SPECIALS, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

/** 当前文件相对 cwd 的 posix 路径;在 cwd 之外时退回去掉前导 `/` 的绝对路径。 */
export function relativeFilename(context) {
  const filename = context.filename ?? context.getFilename();
  const cwd = context.cwd ?? process.cwd();
  const relative = path.isAbsolute(filename) ? path.relative(cwd, filename) : filename;
  const posix = relative.split(path.sep).join("/");
  return posix.startsWith("../") ? filename.split(path.sep).join("/").replace(/^\/+/, "") : posix.replace(/^\.\//, "");
}

/** 当前文件是否被 options.allow 整文件放行。 */
export function isAllowedFile(context, options) {
  const allow = options?.allow;
  if (!Array.isArray(allow) || allow.length === 0) return false;
  const file = relativeFilename(context);
  return allow.some((glob) => globToRegExp(glob).test(file));
}
