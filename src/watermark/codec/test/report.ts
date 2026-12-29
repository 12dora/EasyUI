/**
 * 仿真矩阵结果表:测试辅助里直接写 stdout(库代码禁止 console;这里不在打包范围内)。
 */
export interface SimRow {
  name: string;
  /** 期望:must = 必须解出,none = 必须解不出,record = 只记录。 */
  expect: "must" | "none" | "record";
  ok: boolean;
  /** 同步得分(互相关主峰 / 第二峰)。 */
  sync: number;
  error: string | null;
  ms: number;
}

interface StdoutHost {
  process?: { stdout?: { write(text: string): void } };
}

export function writeTable(title: string, rows: SimRow[]): void {
  const lines = [`\n${title}`, pad("用例", 34) + pad("期望", 8) + pad("结果", 8) + pad("同步", 7) + pad("原因", 12) + "耗时"];
  for (const row of rows) {
    lines.push(pad(row.name, 34) + pad(row.expect, 8) + pad(row.ok ? "解出" : "未解出", 8) + pad(row.sync.toFixed(2), 7) + pad(row.error ?? "-", 12) + `${Math.round(row.ms)} ms`);
  }
  (globalThis as StdoutHost).process?.stdout?.write(lines.join("\n") + "\n");
}

export function writeLine(text: string): void {
  (globalThis as StdoutHost).process?.stdout?.write(text + "\n");
}

function pad(text: string, width: number): string {
  let visible = 0;
  for (const ch of text) visible += ch.charCodeAt(0) > 0xff ? 2 : 1;
  return text + " ".repeat(Math.max(1, width - visible));
}
