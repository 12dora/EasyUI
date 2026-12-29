// easyui-doctor 的 Docker 检查(失败级):每个构建阶段安装依赖前都要已带上 vendor 目录里的 tgz;
// .dockerignore 不能把 vendor 排除在构建上下文之外。构建上下文是 pnpm 工作区根,Dockerfile 放在
// 工作区根或应用目录里;vendor 目录(`vendor`、`frontend/vendor`)由 vendorDirsOf 按依赖解析,相对工作区根。
import {
  failed,
  joinPath,
  listFileNames,
  passed,
  readText,
  skipped,
  stripHashComments,
} from "./doctor-util.mjs";
import { globRegExp, normalizeGlob } from "./doctor-glob.mjs";

const INSTALL_STEP = /\b(?:pnpm|npm|yarn)\s+(?:install|ci|i)\b/;
const dockerFix = (dir) => `在每个安装依赖的阶段里,pnpm install 之前加 COPY ${dir} ./${dir}(构建上下文是 pnpm 工作区根,与 file: 的相对路径一致),并删掉 COPY …packages/easy-enterprise。`;
const ID = "dockerfile-vendor-first";

/** 目录下的 Dockerfile 文件名(Dockerfile、Dockerfile.prod,不含 .dockerignore)。 */
export function findDockerfiles(fs, dir) {
  return listFileNames(fs, dir)
    .filter((name) => /^Dockerfile(?:\.[\w-]+)?$/.test(name) && !name.endsWith(".dockerignore"))
    .map((name) => joinPath(dir, name));
}

/** 把续行(行尾 `\`)并成一条指令,记下起始行号。 */
function toInstructions(text) {
  const out = [];
  let pending = null;
  text.split("\n").forEach((raw, index) => {
    const line = pending ? { ...pending, text: `${pending.text} ${raw.trim()}` } : { line: index + 1, text: raw.trim() };
    if (line.text.endsWith("\\")) pending = { ...line, text: line.text.slice(0, -1).trim() };
    else {
      pending = null;
      if (line.text) out.push(line);
    }
  });
  if (pending) out.push(pending);
  return out;
}

/** 按 FROM 切阶段;FROM 之前的指令(ARG)归入第 0 段。 */
function toStages(instructions) {
  const stages = [{ name: "", instructions: [] }];
  for (const instruction of instructions) {
    const from = /^FROM\s+\S+(?:\s+AS\s+(\S+))?/i.exec(instruction.text);
    if (from) stages.push({ name: from[1] ?? "", line: instruction.line, instructions: [] });
    else stages.at(-1)?.instructions.push(instruction);
  }
  return stages.filter((stage) => stage.instructions.length > 0);
}

/** COPY / ADD 的源路径(去掉 --flag);不是 COPY / ADD 返回 null。 */
function copySources(text) {
  const match = /^(COPY|ADD)\s+(.*)$/i.exec(text);
  if (!match?.[2]) return null;
  const tokens = match[2].split(/\s+/).filter((token) => !token.startsWith("--"));
  return { command: (match[1] ?? "").toUpperCase(), sources: tokens.slice(0, -1).map((source) => source.replace(/^\.\//, "")), fromStage: /--from[=\s]/i.test(match[2]) };
}

/** 源路径带上了 vendor 目录吗:就是它、它里面的文件(单个 tgz),或它的上级目录(含整个上下文 `.`)。 */
function coversVendor(source, vendorDirs) {
  const dir = source.replace(/\/+$/, "");
  return dir === "." || dir === "" || vendorDirs.some((vendor) => dir === vendor || dir.startsWith(`${vendor}/`) || vendor.startsWith(`${dir}/`));
}

/** 这条指令带上了 vendor 吗;带上了返回说明文字。 */
function vendorLabel(copy, vendorDirs) {
  if (copy.fromStage) return null;
  const hit = copy.sources.find((source) => coversVendor(source, vendorDirs));
  if (hit === undefined) return null;
  return hit === "." || hit === "" ? `${copy.command} . .` : `${copy.command} ${hit}`;
}

/** 一个阶段:返回 { install, vendor } 或 { problem }。没有安装步骤返回 null。 */
function inspectStage(stage, vendorDirs) {
  let vendor = null;
  let reusesModules = false;
  for (const { line, text } of stage.instructions) {
    const copy = copySources(text);
    if (copy) {
      const label = vendorLabel(copy, vendorDirs);
      if (label && !vendor) vendor = { label, line };
      if (copy.fromStage && copy.sources.some((source) => source.includes("node_modules"))) reusesModules = true;
    } else if (INSTALL_STEP.test(text)) {
      if (vendor || reusesModules) return { install: line, vendor };
      return { install: line, problem: true };
    }
  }
  return null;
}

function stageName(stage, index) {
  return stage.name ? `阶段 ${stage.name}` : `第 ${index + 1} 个阶段`;
}

function checkDockerfile(fs, file, vendorDirs) {
  const stages = toStages(toInstructions(stripHashComments(readText(fs, file) ?? "")));
  const inspected = stages.map((stage, index) => ({ name: stageName(stage, index), result: inspectStage(stage, vendorDirs) })).filter((entry) => entry.result);
  if (inspected.length === 0) return skipped(ID, file, "没有依赖安装步骤");
  const bad = inspected.find((entry) => entry.result.problem);
  if (bad) return failed(ID, file, `${bad.name}(第 ${bad.result.install} 行)安装依赖前没有 COPY ${vendorDirs[0]}`, dockerFix(vendorDirs[0]));
  const first = inspected.find((entry) => entry.result.vendor)?.result;
  if (!first?.vendor) return passed(ID, file, "安装依赖的阶段复用了已装好的 node_modules");
  return passed(ID, file, `${first.vendor.label}(第 ${first.vendor.line} 行)先于安装依赖(第 ${first.install} 行)`);
}

/** 放 Dockerfile / .dockerignore 的目录:工作区根与各应用目录。 */
export function dockerDirs(apps) {
  return [...new Set([".", ...apps.map((app) => app.dir)])];
}

/** 工作区根与应用目录下的 Dockerfile:每个安装依赖的阶段里,install 之前必须已带上 vendor。 */
export function checkDockerfiles({ fs, apps, vendorDirs = ["vendor"] }) {
  const files = dockerDirs(apps).flatMap((dir) => findDockerfiles(fs, dir));
  if (files.length === 0) return [skipped(ID, "", "没有找到 Dockerfile")];
  return files.map((file) => checkDockerfile(fs, file, vendorDirs));
}

const TGZ_NAME = /^easy-enterprise-ui-.+\.tgz$/;

/** .dockerignore 规则:相对构建上下文根(开头的 `/` 无意义),`!` 表示重新纳入。 */
function dockerignoreRules(text) {
  return stripHashComments(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({ negated: line.startsWith("!"), pattern: normalizeGlob(line.replace(/^!/, "")) }))
    .filter((rule) => rule.pattern !== "")
    .map((rule) => ({ ...rule, re: globRegExp(rule.pattern) }));
}

/** 与 Docker 一致:规则匹配文件本身或它的任一上级目录即生效,按顺序最后一条生效的规则说了算。 */
function isIgnored(rules, file) {
  const parts = file.split("/");
  const chain = parts.map((_, index) => parts.slice(0, index + 1).join("/"));
  let ignored = false;
  for (const rule of rules) if (chain.some((target) => rule.re.test(target))) ignored = !rule.negated;
  return ignored;
}

/** 这个 .dockerignore 排除了哪些 vendor 目录里的 tgz(按 vendor 里实际的 tgz 判定,没有时用示例文件名)。 */
function excludedVendorDirs(text, fs, vendorDirs) {
  const rules = dockerignoreRules(text);
  return vendorDirs.filter((dir) => {
    const names = listFileNames(fs, dir).filter((name) => TGZ_NAME.test(name));
    return (names.length > 0 ? names : ["easy-enterprise-ui-X.Y.Z.tgz"]).some((name) => isIgnored(rules, joinPath(dir, name)));
  });
}

/** .dockerignore(相对工作区根,即构建上下文)不能把 vendor 目录排除在外。 */
export function checkDockerignore({ fs, apps, vendorDirs = ["vendor"] }) {
  const id = "dockerignore-vendor";
  const files = dockerDirs(apps).flatMap((dir) => listFileNames(fs, dir).filter((name) => name.endsWith(".dockerignore")).map((name) => joinPath(dir, name)));
  const vendors = vendorDirs.join("、");
  const hits = files.map((file) => ({ file, dirs: excludedVendorDirs(readText(fs, file) ?? "", fs, vendorDirs) })).filter((hit) => hit.dirs.length > 0);
  if (hits.length > 0) {
    const dir = hits[0]?.dirs[0] ?? vendorDirs[0];
    const fix = `.dockerignore 里删掉排除 ${dir}(或其上级目录)的规则,或在其后加一行 !${dir}。`;
    return failed(id, hits.map((hit) => hit.file).join("、"), `排除了 ${dir}/,镜像里装不上 file: tgz`, fix);
  }
  return passed(id, files.join("、"), files.length > 0 ? `没有排除 ${vendors}/` : "没有 .dockerignore");
}
