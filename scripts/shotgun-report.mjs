// 霰弹门禁:仅供评审的候选(不判定、不进基线)。
//
// 只列与本次改动文件有关的条目,最多 30 行,涉及文件多的排前面:
//   - `.prop === "字面量"` / `!==` 比较出现在 ≥ 5 个文件;
//   - 常量标签映射对象(≥ 3 组 key = 常量)在 ≥ 2 个文件里各写一份。
// 只依赖 node 内置模块。

export const REPORT_LIMIT = 30;
const MIN_COMPARISON_FILES = 5;
const MIN_LABEL_MAP_FILES = 2;

function collect(files, kind, pickDisplay) {
  const groups = new Map();
  for (const file of files) {
    for (const item of file.features[kind]) {
      const group = groups.get(item[0]) ?? { display: pickDisplay(item), byFile: new Map() };
      if (!group.byFile.has(file.abs)) group.byFile.set(file.abs, { rel: file.rel, line: item[item.length - 1] });
      groups.set(item[0], group);
    }
  }
  return groups;
}

function candidates(groups, minFiles, label, changed) {
  const out = [];
  for (const group of groups.values()) {
    if (group.byFile.size < minFiles) continue;
    const touched = [...group.byFile].filter(([abs]) => changed.has(abs)).map(([, at]) => at);
    if (touched.length === 0) continue;
    const where = touched.slice(0, 3).map((at) => `${at.rel}:${at.line}`).join("、");
    out.push({ files: group.byFile.size, text: `${label} ${group.display} 出现在 ${group.byFile.size} 个文件(本次改动:${where})` });
  }
  return out;
}

/**
 * files = [{abs, rel, features}];changed = 本次改动的绝对路径集合。-> string[](最多 REPORT_LIMIT 行)
 */
export function buildReport(files, changed) {
  if (changed.size === 0) return [];
  const comparisons = collect(files, "cmps", (item) => item[0]);
  const labelMaps = collect(files, "maps", (item) => item[1]);
  return [
    ...candidates(comparisons, MIN_COMPARISON_FILES, "比较", changed),
    ...candidates(labelMaps, MIN_LABEL_MAP_FILES, "标签映射", changed),
  ]
    .sort((a, b) => b.files - a.files || a.text.localeCompare(b.text))
    .slice(0, REPORT_LIMIT)
    .map((entry) => entry.text);
}
