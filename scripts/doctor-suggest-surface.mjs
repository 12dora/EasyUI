// `easyui-doctor --suggest` 的「库公共导出」索引:从已安装包的 api-surface.json 读出每个入口导出了哪些名字(与种类)。
// 「抄来的库代码」类检测器共用;装的包里没有 surface 时退回 CLI 自己的包(与 suggest-root-import 同一规则)。
import { subpathIndex } from "./codemod-subpath-plan.mjs";
import { surfaceTexts } from "./doctor-suggest-imports.mjs";
import { PACKAGE_NAME } from "./doctor-util.mjs";

const cache = new WeakMap();

function parseEntries(text) {
  try {
    return JSON.parse(text)?.entries ?? null;
  } catch {
    return null;
  }
}

function build(lib) {
  const [surfaceText, packageText] = surfaceTexts(lib);
  const entries = surfaceText ? parseEntries(surfaceText) : null;
  const root = entries?.["."] ?? null;
  if (!root) return null;
  const index = subpathIndex(surfaceText, packageText);
  const allNames = new Set(Object.values(entries).flatMap((names) => Object.keys(names)));
  return {
    kindOf: (name) => root[name] ?? null,
    /** 某个入口(`./testing/playwright`)的导出:{ 名字: 种类 };没有这个入口返回 null。 */
    entry: (key) => entries[key] ?? null,
    /** 导出名最具体的可 import 模块(`@easy-enterprise/ui/primitives`);没有子路径就是根入口。 */
    moduleOf: (name) => index?.subpathOf(name) ?? PACKAGE_NAME,
    isExported: (name) => allNames.has(name),
  };
}

/** 库公共导出索引;读不到 surface 返回 null(调用方当作「不知道」,不报)。同一个 lib 只解析一次。 */
export function librarySurface(lib) {
  if (!cache.has(lib)) cache.set(lib, build(lib));
  return cache.get(lib);
}
