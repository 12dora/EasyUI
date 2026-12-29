// easyui-doctor 的样式检查(失败级):globals.css 的 @source 与 layers.css 顺序。
// vitest 见 doctor-vitest.mjs,Docker 见 doctor-docker.mjs。
import path from "node:path";
import {
  PACKAGE_NAME,
  failed,
  firstExisting,
  joinPath,
  lineOf,
  passed,
  skipped,
  stripCssComments,
} from "./doctor-util.mjs";

// 前几项是 Next 的 globals.css,后两项是 Vite 应用常见的入口样式(EasyAuth 是 src/styles/index.css)。
const GLOBALS_CSS = ["app/globals.css", "src/app/globals.css", "styles/globals.css", "src/styles/globals.css", "globals.css", "src/styles/index.css", "src/index.css"];
const INSTALLED_SRC = `node_modules/${PACKAGE_NAME}/src`;
const LAYERS_IMPORT = /^@easy-enterprise\/ui\/(?:src\/)?layers\.css$/;

/** 本应用的 globals.css(相对 frontend 根);找不到返回 null。 */
export function findGlobalsCss(fs, app) {
  return firstExisting(
    fs,
    GLOBALS_CSS.map((name) => joinPath(app.dir, name)),
  );
}

// ---------- Tailwind @source ----------

function sourceFix(app, cssFile) {
  const relative = path.posix.relative(path.posix.dirname(cssFile), joinPath(app.dir, INSTALLED_SRC));
  return `${cssFile} 里写 @source "${relative}"(相对本文件指向安装后的包),并删掉 packages/easy-enterprise。`;
}

/** Tailwind v4 不扫 node_modules:@source 必须指向安装后的包源码。 */
export function checkTailwindSource({ fs, app }) {
  const id = "tailwind-source";
  const css = findGlobalsCss(fs, app);
  if (css === null) return skipped(id, app.dir, "没有找到 globals.css");
  const sources = [...stripCssComments(css.text).matchAll(/@source\s+(?!not\b)["']?([^"';\s]+)["']?/g)].map((match) => match[1] ?? "");
  const fix = sourceFix(app, css.file);
  if (sources.some((source) => source.includes("packages/easy-enterprise"))) {
    return failed(id, css.file, "@source 仍指向 packages/easy-enterprise", fix);
  }
  const expected = [joinPath(app.dir, INSTALLED_SRC), INSTALLED_SRC];
  const resolved = sources.map((source) => joinPath(path.posix.dirname(css.file), source).replace(/\/+$/, ""));
  if (resolved.some((target) => expected.includes(target))) return passed(id, css.file, `@source 指向 ${INSTALLED_SRC}`);
  const wrong = resolved.find((target) => target.endsWith(INSTALLED_SRC));
  if (wrong) return failed(id, css.file, `@source 解析到 ${wrong},应为 ${expected[0]}`, fix);
  return failed(id, css.file, "缺少指向安装后的包的 @source", fix);
}

// ---------- layers.css ----------

const layersFix = (cssFile) => `去掉注释后 ${cssFile} 的第一条语句必须是 @import "@easy-enterprise/ui/layers.css";,之后才是 @import "tailwindcss"(见 CHANGELOG 0.2.0)。`;

function layersProblem(code, first) {
  if (!/@import\s+["']@easy-enterprise\/ui\/(?:src\/)?layers\.css["']/.test(code)) return "没有 @import layers.css";
  return `第一条语句是 @${first?.[1] ?? "?"} ${first?.[2] ?? ""},layers.css 排在它后面`.replace(" ,", ",");
}

/** layers.css 必须是第一条 at-rule,排在 tailwindcss 之前。 */
export function checkLayersOrder({ fs, app }) {
  const id = "layers-css-first";
  const css = findGlobalsCss(fs, app);
  if (css === null) return skipped(id, app.dir, "没有找到 globals.css");
  const code = stripCssComments(css.text);
  const first = /@([\w-]+)\s*(?:url\()?\s*["']?([^"';)\s]*)/.exec(code);
  if (first?.[1] === "import" && LAYERS_IMPORT.test(first[2] ?? "")) {
    return passed(id, css.file, `layers.css 在第 ${lineOf(code, first.index)} 行,先于其他语句`);
  }
  return failed(id, css.file, layersProblem(code, first), layersFix(css.file));
}
