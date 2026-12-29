// easyui-codemod 的 unified diff(--dry-run 输出)。按行比较,先剥公共前后缀再对中段做 LCS。
const CONTEXT = 3;
const MAX_CELLS = 4_000_000;

function lcsTable(a, b) {
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  return table;
}

function middleOps(a, b) {
  if (a.length * b.length > MAX_CELLS) return [...a.map((line) => ({ t: "-", line })), ...b.map((line) => ({ t: "+", line }))];
  const width = b.length + 1;
  const table = lcsTable(a, b);
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      ops.push({ t: " ", line: a[i] });
      i += 1;
      j += 1;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
      ops.push({ t: "-", line: a[i] });
      i += 1;
    } else {
      ops.push({ t: "+", line: b[j] });
      j += 1;
    }
  }
  ops.push(...a.slice(i).map((line) => ({ t: "-", line })), ...b.slice(j).map((line) => ({ t: "+", line })));
  return ops;
}

function diffOps(aLines, bLines) {
  let prefix = 0;
  while (prefix < aLines.length && prefix < bLines.length && aLines[prefix] === bLines[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < aLines.length - prefix && suffix < bLines.length - prefix && aLines[aLines.length - 1 - suffix] === bLines[bLines.length - 1 - suffix]) suffix += 1;
  const head = aLines.slice(0, prefix).map((line) => ({ t: " ", line }));
  const tail = aLines.slice(aLines.length - suffix).map((line) => ({ t: " ", line }));
  return [...head, ...middleOps(aLines.slice(prefix, aLines.length - suffix), bLines.slice(prefix, bLines.length - suffix)), ...tail];
}

/** 把有改动的 op 下标按上下文合并成区间 [from, to)。 */
function hunkRanges(ops) {
  const ranges = [];
  ops.forEach((op, index) => {
    if (op.t === " ") return;
    const from = Math.max(0, index - CONTEXT);
    const to = Math.min(ops.length, index + CONTEXT + 1);
    const last = ranges[ranges.length - 1];
    if (last && from <= last[1]) last[1] = to;
    else ranges.push([from, to]);
  });
  return ranges;
}

function renderHunk(ops, positions, [from, to]) {
  const slice = ops.slice(from, to);
  const oldCount = slice.filter((op) => op.t !== "+").length;
  const newCount = slice.filter((op) => op.t !== "-").length;
  const oldStart = oldCount === 0 ? positions[from].a : positions[from].a + 1;
  const newStart = newCount === 0 ? positions[from].b : positions[from].b + 1;
  return [`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`, ...slice.map((op) => `${op.t}${op.line}`)];
}

/** unified diff 文本;两边相同返回空串。 */
export function unifiedDiff(file, before, after) {
  if (before === after) return "";
  const ops = diffOps(before.split("\n"), after.split("\n"));
  const positions = [];
  let a = 0;
  let b = 0;
  for (const op of ops) {
    positions.push({ a, b });
    if (op.t !== "+") a += 1;
    if (op.t !== "-") b += 1;
  }
  const lines = [`--- a/${file}`, `+++ b/${file}`];
  for (const range of hunkRanges(ops)) lines.push(...renderHunk(ops, positions, range));
  return lines.join("\n");
}
