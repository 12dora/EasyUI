// easyui-check-test-lint 的基线:`{ "<相对路径>": { "<规则>": <条数> } }`,两级 key 排序、2 空格缩进。
// 判定只看条数:某文件某规则超过基线(或基线里没有)即为新增;低于基线只提示可收紧。
// 收紧(--update)逐项取 min(基线, 当前),删掉已删除文件与归零的项,从不调高、不新增。纯函数。

/** findings → { 文件: { 规则: 条数 } }。 */
export function countFindings(findings) {
  const counts = {};
  for (const { file, rule } of findings) {
    counts[file] ??= {};
    counts[file][rule] = (counts[file][rule] ?? 0) + 1;
  }
  return counts;
}

/** 排序后的稳定 JSON 文本(末尾换行)。 */
export function formatBaseline(counts) {
  const sorted = {};
  for (const file of Object.keys(counts).sort()) {
    const rules = Object.entries(counts[file]).filter(([, count]) => count > 0);
    if (rules.length > 0) sorted[file] = Object.fromEntries(rules.sort(([a], [b]) => a.localeCompare(b)));
  }
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

/** 解析基线文本;形状不对抛错(由 CLI 转成退出码 2)。 */
export function parseBaseline(text) {
  const json = JSON.parse(text);
  if (!isPlainObject(json)) throw new Error("顶层必须是对象");
  for (const [file, rules] of Object.entries(json)) {
    if (!isPlainObject(rules)) throw new Error(`${file} 的值必须是对象`);
    const bad = Object.entries(rules).find(([, count]) => !Number.isInteger(count) || count < 0);
    if (bad) throw new Error(`${file} / ${bad[0]} 的条数必须是非负整数`);
  }
  return json;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {{ file: string, rule: string }[]} findings 本次扫描到的全部问题
 * @param {Record<string, Record<string, number>>} baseline
 * @param {{ scanned: (file: string) => boolean, exists: (file: string) => boolean }} scope
 *   scanned:本次扫描覆盖的文件(--changed 时只是一部分);exists:文件是否还在(已删文件的基线项算可收紧)
 * @returns {{ regressions: { file: string, rule: string, count: number, baseline: number }[], improvements: { file: string, rule: string, count: number, baseline: number }[] }}
 */
export function compareBaseline(findings, baseline, scope) {
  const counts = countFindings(findings);
  return { regressions: regressionsOf(counts, baseline), improvements: improvementsOf(counts, baseline, scope) };
}

function regressionsOf(counts, baseline) {
  const regressions = [];
  for (const [file, rules] of Object.entries(counts)) {
    for (const [rule, count] of Object.entries(rules)) {
      const allowed = baseline[file]?.[rule] ?? 0;
      if (count > allowed) regressions.push({ file, rule, count, baseline: allowed });
    }
  }
  return regressions;
}

function improvementsOf(counts, baseline, scope) {
  const improvements = [];
  for (const [file, rules] of Object.entries(baseline)) {
    if (!scope.scanned(file) && scope.exists(file)) continue;
    for (const [rule, allowed] of Object.entries(rules)) {
      const count = counts[file]?.[rule] ?? 0;
      if (count < allowed) improvements.push({ file, rule, count, baseline: allowed });
    }
  }
  return improvements;
}

/**
 * 只收紧的基线重写。
 * @returns {{ next: Record<string, Record<string, number>>, refused: { file: string, rule: string, count: number, baseline: number }[], shrunk: number }}
 *   refused:当前多于基线(含基线里没有)的项,不写入;shrunk:被调低或删除的项数
 */
export function tightenBaseline(findings, baseline, exists) {
  const counts = countFindings(findings);
  const next = {};
  let shrunk = 0;
  for (const [file, rules] of Object.entries(baseline)) {
    const current = exists(file) ? (counts[file] ?? {}) : {};
    for (const [rule, allowed] of Object.entries(rules)) {
      const value = Math.min(allowed, current[rule] ?? 0);
      if (value < allowed) shrunk += 1;
      if (value > 0) (next[file] ??= {})[rule] = value;
    }
  }
  return { next, refused: regressionsOf(counts, baseline), shrunk };
}
