// easyui-doctor 的 smells 接线检查(警告级):找出 `easyui-check-smells` 脚本,按它的 --config / --cwd
// 解析配置文件,确认配置展开了 @easy-enterprise/ui/eslint-smells;根 package.json 里的接线只要
// --targets 覆盖了本应用也算(多应用工作区子应用就是这种)。
import { joinPath, passed, readJson, readText, warned } from "./doctor-util.mjs";

const SMELLS_BIN = "easyui-check-smells";
const SMELLS_FRAGMENT = "@easy-enterprise/ui/eslint-smells";
const DEFAULT_CONFIG = "eslint.config.mjs";
const ID = "smells-wiring";
const FIX = `package.json 加 smells 脚本 ${SMELLS_BIN} --config <文件> --targets … --baseline .code-smells-baseline.json,并让该 config 展开 ${SMELLS_FRAGMENT}(docs/GATES.md「宿主怎么接」)。`;

function unquote(token) {
  return token.replace(/^["']|["']$/g, "");
}

/** 一条 shell 片段 → { config, cwd, targets };不是 easyui-check-smells 调用返回 null。 */
function parseInvocation(segment) {
  const tokens = segment.trim().split(/\s+/).map(unquote);
  const start = tokens.findIndex((token) => token.endsWith(SMELLS_BIN));
  if (start < 0) return null;
  const call = { config: DEFAULT_CONFIG, cwd: ".", targets: [] };
  let collecting = false;
  for (let index = start + 1; index < tokens.length; index += 1) {
    const token = tokens[index] ?? "";
    if (token === "--config" || token === "--cwd") {
      call[token.slice(2)] = tokens[index + 1] ?? "";
      index += 1;
      collecting = false;
    } else if (token.startsWith("--")) collecting = token === "--targets";
    else if (collecting) call.targets.push(token.replace(/^\.\//, "").replace(/\/+$/, ""));
  }
  return call;
}

function invocationsOf(json) {
  const scripts = Object.values(json?.scripts ?? {}).filter((value) => typeof value === "string");
  return scripts.flatMap((script) => script.split(/&&|\|\||[;|]/)).map(parseInvocation).filter(Boolean);
}

/** --targets 是否覆盖本应用(相对 frontend 根);app 是根包时,不在 apps/ 下的目录算它的。 */
function covers({ base, targets, appDir }) {
  return targets.some((target) => {
    const full = joinPath(base, target);
    if (appDir === ".") return full === "." || !full.startsWith("apps/");
    return full === "." || full === appDir || full.startsWith(`${appDir}/`) || appDir.startsWith(`${full}/`);
  });
}

/** 一次调用的问题;没问题返回 null。 */
function problemOf({ fs, call, source, appDir }) {
  const base = joinPath(source, call.cwd);
  const configFile = joinPath(base, call.config);
  const text = readText(fs, configFile);
  if (text === null) return `${configFile} 不存在`;
  if (!text.includes(SMELLS_FRAGMENT)) return `${configFile} 没有展开 ${SMELLS_FRAGMENT}`;
  if (!covers({ base, targets: call.targets, appDir })) return `${joinPath(source, "package.json")} 的 --targets 没有覆盖 ${appDir}`;
  return null;
}

/** 应用自己的 package.json 与(应用不是根包时)frontend 根 package.json 里的 smells 脚本。 */
export function checkSmellsWiring({ fs, app }) {
  const sources = app.dir === "." ? ["."] : [app.dir, "."];
  const calls = sources.flatMap((source) => invocationsOf(readJson(fs, joinPath(source, "package.json"))).map((call) => ({ call, source })));
  if (calls.length === 0) return warned(ID, app.dir, `scripts 里没有 ${SMELLS_BIN}`, FIX);
  const problems = calls.map(({ call, source }) => problemOf({ fs, call, source, appDir: app.dir }));
  const index = problems.indexOf(null);
  if (index >= 0) return passed(ID, joinPath(calls[index]?.source ?? ".", "package.json"), "smells 门禁已接上");
  return warned(ID, app.dir, problems.filter(Boolean).join(";"), FIX);
}
