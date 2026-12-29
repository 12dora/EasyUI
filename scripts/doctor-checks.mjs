// easyui-doctor 的「接入项」检查(失败级):pnpm 配置、版本 tgz 依赖、transpilePackages。
// vendor 目录可以在工作区根(`vendor/`),也可以在应用目录里(`frontend/vendor/`,EasyAuth 形态)。
// 每个函数返回一条或一组检查结果(doctor-util.mjs 的 item),只读注入的 fs,不碰真实磁盘。
import path from "node:path";
import {
  PACKAGE_NAME,
  arrayValue,
  dependencyOf,
  failed,
  firstExisting,
  hasStringLiteral,
  joinPath,
  listFileNames,
  passed,
  readJson,
  readText,
  skipped,
  stripHashComments,
  stripJsComments,
  warned,
  yamlList,
} from "./doctor-util.mjs";

const VENDOR_DEPENDENCY = /^file:((?:\.{1,2}\/)*vendor\/easy-enterprise-ui-(\d+\.\d+\.\d+[\w.-]*)\.tgz)$/;
const VENDOR_TGZ_NAME = /^easy-enterprise-ui-(.+)\.tgz$/;
const PINNED_PNPM = /^pnpm@\d+\.\d+\.\d+(?:\+\S+)?$/;
const NEXT_CONFIGS = ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.mts", "next.config.cjs"];

const RELEASE_AGE_FIX = `在 pnpm-workspace.yaml 加 minimumReleaseAgeExclude: ["${PACKAGE_NAME}"](pnpm 11 会去 registry 核对 file: 包,--frozen-lockfile 因此失败)。`;

/** pnpm-workspace.yaml 必须豁免发布时长校验。 */
export function checkReleaseAgeExclude(fs) {
  const id = "release-age-exclude";
  const file = "pnpm-workspace.yaml";
  const text = readText(fs, file);
  if (text === null) return failed(id, file, "缺少 pnpm-workspace.yaml", RELEASE_AGE_FIX);
  const list = yamlList(stripHashComments(text, { trailing: true }), "minimumReleaseAgeExclude");
  if (list === null) return failed(id, file, "缺少 minimumReleaseAgeExclude", RELEASE_AGE_FIX);
  if (!list.includes(PACKAGE_NAME)) return failed(id, file, `豁免名单里没有 ${PACKAGE_NAME}`, RELEASE_AGE_FIX);
  return passed(id, file, `已豁免 ${PACKAGE_NAME}`);
}

const PACKAGE_MANAGER_FIX = '在工作区根 package.json(仓库根没有 package.json 时在应用 package.json)设置 "packageManager": "pnpm@X.Y.Z"(精确版本,与 EasyUI 一致,避免 lockfile 漂移)。';

/** packageManager 必须钉死 pnpm 版本(CI 的 pnpm/action-setup 读这一字段);工作区根没有 package.json 时逐个看应用包。 */
export function checkPackageManager({ fs, apps }) {
  const id = "package-manager";
  const files = fs.exists("package.json") || apps.length === 0 ? ["package.json"] : apps.map((app) => joinPath(app.dir, "package.json"));
  return files.map((file) => {
    const value = readJson(fs, file)?.packageManager;
    if (typeof value === "string" && PINNED_PNPM.test(value)) return passed(id, file, `已钉死 ${value}`);
    const detail = typeof value === "string" ? `packageManager "${value}" 不是精确版本` : "缺少 packageManager";
    return failed(id, file, detail, PACKAGE_MANAGER_FIX);
  });
}

/** 应用可用的 vendor 目录:工作区根的 vendor/,或应用自己的 vendor/。 */
function allowedVendorDirs(app) {
  return [...new Set(["vendor", joinPath(app.dir, "vendor")])];
}

function dependencyFix(app) {
  const own = app.dir === "." ? "" : `,或放到本应用的 vendor/ 并写成 file:vendor/easy-enterprise-ui-X.Y.Z.tgz`;
  const prefix = app.dir === "." ? "./" : `${path.posix.relative(app.dir, ".")}/`;
  return `把 tgz 放到工作区根的 vendor/,依赖写成 file:${prefix}vendor/easy-enterprise-ui-X.Y.Z.tgz${own}(路径相对本 package.json,只留一个版本)。`;
}

/** 依赖值解析出的 tgz 路径(相对工作区根)与版本;不是 file: vendor tgz 返回 null。 */
function vendorTarget(fs, app) {
  const value = dependencyOf(readJson(fs, joinPath(app.dir, "package.json"))) ?? "";
  const match = VENDOR_DEPENDENCY.exec(value);
  return { value, target: match?.[1] ? joinPath(app.dir, match[1]) : null, version: match?.[2] };
}

/** 一个 package.json 的 @easy-enterprise/ui 依赖:file: 指向 vendor 里真实存在的 tgz。通过时附带 target / version。 */
function checkAppDependency(fs, app) {
  const id = "vendor-dependency";
  const file = joinPath(app.dir, "package.json");
  const { value, target, version } = vendorTarget(fs, app);
  const fix = dependencyFix(app);
  if (target === null) return { result: failed(id, file, `依赖是 "${value}",应是 file: 指向 vendor 里的 tgz`, fix) };
  const allowed = allowedVendorDirs(app);
  if (!allowed.includes(path.posix.dirname(target))) return { result: failed(id, file, `tgz 路径解析到 ${target},应在 ${allowed.join("/ 或 ")}/ 下`, fix) };
  if (!fs.exists(target)) return { result: failed(id, file, `tgz 不存在:${target}`, fix) };
  return { result: passed(id, file, `指向 ${target}`), target, version };
}

/** 各应用依赖实际指向的 vendor 目录(相对工作区根);一个都解析不出时按工作区根的 vendor。 */
export function vendorDirsOf(fs, apps) {
  const dirs = apps.flatMap((app) => {
    const { target } = vendorTarget(fs, app);
    const dir = target === null ? null : path.posix.dirname(target);
    return dir !== null && allowedVendorDirs(app).includes(dir) ? [dir] : [];
  });
  return dirs.length > 0 ? [...new Set(dirs)] : ["vendor"];
}

/** vendor 目录里只能有一个 tgz,且所有 package.json 指向同一个。 */
function checkVendorDirectory(fs, vendorDirs, targets) {
  const id = "vendor-single-version";
  const dir = vendorDirs[0] ?? "vendor";
  if (vendorDirs.length > 1 || new Set(targets).size > 1) {
    return failed(id, vendorDirs.join("、"), "各 package.json 指向了不同的 tgz", "让所有声明 @easy-enterprise/ui 的 package.json 指向同一个 vendor 目录里的同一个 tgz。");
  }
  const names = listFileNames(fs, dir).filter((name) => VENDOR_TGZ_NAME.test(name));
  const fix = `${dir}/ 里只保留当前使用的一个 easy-enterprise-ui-X.Y.Z.tgz,其余删除。`;
  if (names.length === 0) return failed(id, dir, `${dir}/ 里没有 easy-enterprise-ui-*.tgz`, fix);
  if (names.length > 1) return failed(id, dir, `${dir}/ 里有 ${names.length} 个 tgz(${names.join("、")})`, fix);
  return passed(id, dir, `只有 ${names[0]}`);
}

/** 已安装的包版本应与 tgz 一致;没装就跳过,不一致只警告(重新 install 即可)。 */
function checkInstalledVersion(fs, app, version) {
  const id = "vendor-installed-version";
  const found = firstExisting(fs, [
    joinPath(app.dir, "node_modules", PACKAGE_NAME, "package.json"),
    joinPath("node_modules", PACKAGE_NAME, "package.json"),
  ]);
  if (found === null) return skipped(id, app.dir, "未安装(先 pnpm install)");
  let installed = "";
  try {
    installed = JSON.parse(found.text).version ?? "";
  } catch {
    installed = "";
  }
  if (installed === version) return passed(id, found.file, `已安装 ${installed}`);
  return warned(id, found.file, `已安装 ${installed || "未知"},tgz 是 ${version}`, "重新执行 pnpm install(必要时先删 node_modules)。");
}

/** 依赖行、vendor 目录、已装版本三项。 */
export function checkVendor({ fs, apps, vendorDirs = vendorDirsOf(fs, apps) }) {
  const checked = apps.map((app) => ({ app, ...checkAppDependency(fs, app) }));
  const good = checked.filter((entry) => entry.target !== undefined);
  const out = checked.map((entry) => entry.result);
  out.push(checkVendorDirectory(fs, vendorDirs, good.map((entry) => entry.target)));
  for (const { app, version } of good) out.push(checkInstalledVersion(fs, app, version));
  return out;
}

const TRANSPILE_FIX = `next.config 保留 transpilePackages: ["${PACKAGE_NAME}"] 与 optimizePackageImports(包内是 TS 源码,Next 必须编译它)。`;

/** next.config 必须有 transpilePackages 包含本包。 */
export function checkTranspilePackages({ fs, app }) {
  const id = "transpile-packages";
  const found = firstExisting(
    fs,
    NEXT_CONFIGS.map((name) => joinPath(app.dir, name)),
  );
  if (found === null) return skipped(id, app.dir, "没有 next.config(非 Next 应用)");
  const inner = arrayValue(stripJsComments(found.text), "transpilePackages");
  if (inner === null) return failed(id, found.file, "缺少 transpilePackages", TRANSPILE_FIX);
  if (!hasStringLiteral(inner, PACKAGE_NAME)) return failed(id, found.file, `transpilePackages 里没有 ${PACKAGE_NAME}`, TRANSPILE_FIX);
  return passed(id, found.file, `transpilePackages 含 ${PACKAGE_NAME}`);
}
