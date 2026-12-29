// easyui-check-test-lint 的三种模式(比对 / --update / --init)与输出(人读 / --json)。
import { compareBaseline, countFindings, formatBaseline, tightenBaseline } from "./test-lint-baseline.mjs";

export const BASELINE_FILE = ".test-lint-baseline.json";
export const COMMAND = "easyui-check-test-lint";
const MAX_LISTED = 200;

export class UsageError extends Error {}

const ALLOW_HINT = "确需保留的写法在同一行或上一行写 // test-lint-allow <规则>: <原因>;不要手改基线。";

function commandWith(options, flag) {
  return options.cwd === "." ? `${COMMAND} ${flag}` : `${COMMAND} --cwd ${options.cwd} ${flag}`;
}

function totals(findings) {
  const byRule = {};
  for (const { rule } of findings) byRule[rule] = (byRule[rule] ?? 0) + 1;
  return byRule;
}

function formatFinding({ file, line, rule, message }) {
  return `${file}:${line} ${rule} ${message}`;
}

/** 新增问题的行:基线里没有的文件 / 规则直接列;超出基线的先给一行「现 M / 基线 N」再列该组全部位置(条数口径分不出哪条是新的)。 */
function regressionLines(regressions, findings) {
  const lines = [];
  for (const { file, rule, count, baseline } of regressions) {
    const group = findings.filter((finding) => finding.file === file && finding.rule === rule);
    if (baseline > 0) lines.push(`${file} ${rule}:现 ${count} 处 / 基线 ${baseline} 处`);
    lines.push(...group.map((finding) => `${baseline > 0 ? "  " : ""}${formatFinding(finding)}`));
  }
  return lines;
}

function writeCheck({ write, options, scan, result, elapsed }) {
  const added = result.regressions.reduce((sum, entry) => sum + entry.count - entry.baseline, 0);
  if (added > 0) {
    const lines = regressionLines(result.regressions, scan.findings);
    const shown = lines.slice(0, MAX_LISTED).map((line) => `  ${line}`);
    if (lines.length > MAX_LISTED) shown.push(`  … 另有 ${lines.length - MAX_LISTED} 行`);
    write([`测试写法检查失败:${added} 处新增(基线只减不增)`, ...shown, ALLOW_HINT].join("\n"));
    return;
  }
  const scope = scan.partial ? `检查 ${scan.files.length} 个改动文件` : `扫描 ${scan.files.length} 个文件`;
  write(`测试写法检查通过:${scope},存量 ${scan.findings.length} 处,未超基线(${elapsed} ms)。`);
  if (result.improvements.length > 0) write(`${result.improvements.length} 项已减少,可运行 ${commandWith(options, "--update")} 收紧基线`);
}

function runCheck({ options, fs, scan, baseline, write, elapsed }) {
  const requested = new Set(scan.requested);
  const scope = { scanned: scan.partial ? (file) => requested.has(file) : () => true, exists: (file) => fs.exists(file) };
  const result = compareBaseline(scan.findings, baseline ?? {}, scope);
  const regressed = new Set(result.regressions.map(({ file, rule }) => `${file}\n${rule}`));
  const ok = result.regressions.length === 0;
  if (options.json) {
    const findings = scan.findings.map((finding) => ({ ...finding, new: regressed.has(`${finding.file}\n${finding.rule}`) }));
    write(JSON.stringify({ ok, mode: scan.partial ? "changed" : "full", elapsedMs: elapsed, files: scan.files.length, totals: totals(scan.findings), regressions: result.regressions, improvements: result.improvements, findings }, null, 2));
  } else writeCheck({ write, options, scan, result, elapsed });
  return ok ? 0 : 1;
}

function runInit({ options, fs, scan, baseline, write }) {
  if (baseline !== null) throw new UsageError(`${BASELINE_FILE} 已存在;收紧用 ${commandWith(options, "--update")}。`);
  const counts = countFindings(scan.findings);
  fs.writeFile(BASELINE_FILE, formatBaseline(counts));
  const files = Object.keys(counts).length;
  if (options.json) write(JSON.stringify({ ok: true, mode: "init", files, totals: totals(scan.findings) }, null, 2));
  else write(`已登记基线:${files} 个文件 / ${scan.findings.length} 处存量 -> ${BASELINE_FILE}`);
  return 0;
}

function runUpdate({ options, fs, scan, baseline, write }) {
  if (baseline === null) throw new UsageError(`没有 ${BASELINE_FILE};首次登记用 ${commandWith(options, "--init")}。`);
  const { next, refused, shrunk } = tightenBaseline(scan.findings, baseline, (file) => fs.exists(file));
  fs.writeFile(BASELINE_FILE, formatBaseline(next));
  if (options.json) write(JSON.stringify({ ok: refused.length === 0, mode: "update", shrunk, refused }, null, 2));
  else {
    write(shrunk > 0 ? `基线已收紧:${shrunk} 项调低或删除 -> ${BASELINE_FILE}` : "基线没有可收紧的项。");
    if (refused.length > 0) {
      const lines = refused.slice(0, MAX_LISTED).map(({ file, rule, count, baseline: allowed }) => `  ${file} ${rule}:现 ${count} 处 / 基线 ${allowed} 处`);
      write([`拒绝登记 ${refused.length} 项(新增或超出基线,基线只减不增;请修掉或加 test-lint-allow):`, ...lines].join("\n"));
    }
  }
  return refused.length === 0 ? 0 : 1;
}

/**
 * @param {{ options: object, fs: { exists: Function, writeFile: Function }, scan: { partial: boolean, requested: string[], files: string[], findings: object[] }, baseline: object | null, write: (text: string) => void, elapsed: number }} input
 * @returns {number} 退出码
 */
export function runModes(input) {
  if (input.options.init) return runInit(input);
  if (input.options.update) return runUpdate(input);
  return runCheck(input);
}
