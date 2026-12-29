/**
 * `easyui-doctor --suggest`:suggest-readable-scale 检测器用例(在 万 / 亿 / 吨 附近手写 toFixed / Intl.NumberFormat)。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { READABLE_SCALE_ID } from "./doctor-suggest-readable.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];

function suggest(sources, version = "0.118.0") {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }) };
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: APPS });
}

function hits(checks) {
  return checks.filter((check) => check.id === READABLE_SCALE_ID && check.status === "warn");
}

describe("suggest-readable-scale", () => {
  it("报出在 万 / 亿 / 吨 附近手写的 toFixed 与 Intl.NumberFormat,并区分金额 / 重量建议", () => {
    const code = [
      "export function fmt(v: number, kg: number) {",
      "  const a = `${(v / 1e4).toFixed(1)}万`;",
      "  const b = (v / 1e8).toFixed(2) + '亿';",
      "  const c = new Intl.NumberFormat('zh-CN').format(kg / 1000) + ' 吨';",
      "  const d = `${(kg / 1e7).toFixed(2)}万吨`;",
      "  return <span>{(kg / 1000).toFixed(2)}吨</span>;",
      "}",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }));
    expect(found.map((c) => c.line)).toEqual([2, 3, 4, 5, 6]);
    expect(found[0].replacement).toContain("<Money");
    expect(found[1].replacement).toContain("<Money");
    expect(found[2].replacement).toContain("<Quantity");
    expect(found[3].replacement).toContain("<Quantity");
    expect(found[4].replacement).toContain("<Quantity");
  });

  it("普通 toFixed / 测试文件 / 忽略注释不报;库版本低于 0.118.0 跳过", () => {
    const code = [
      "export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;",
      "// easyui-suggest-ignore suggest-readable-scale",
      "export const ok = (v: number) => `${(v / 1e4).toFixed(1)}万`;",
    ].join("\n");
    const sample = "export const bad = (v: number) => `${(v / 1e4).toFixed(1)}万`;";
    expect(hits(suggest({ "a.tsx": code, "a.test.tsx": sample }))).toEqual([]);
    const old = suggest({ "a.tsx": sample }, "0.117.0");
    expect(hits(old)).toEqual([]);
    expect(old.find((c) => c.id === READABLE_SCALE_ID)?.status).toBe("skip");
  });
});
