import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { LAYER_Z, LAYER_Z_CLASS } from "./layer-tiers";

// 浮层层级只有一处出处:类名与数值一一对应,源码里不再手写浮层档(≥ 1000)的 z 值。
const SRC = join(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("浮层层级", () => {
  it("类名与数值一致,档位自下而上:modal < fieldTip < popover < tour < toast", () => {
    for (const [tier, cls] of Object.entries(LAYER_Z_CLASS)) {
      expect(cls).toBe(`z-[${LAYER_Z[tier as keyof typeof LAYER_Z]}]`);
    }
    const order = [LAYER_Z.modal, LAYER_Z.fieldTip, LAYER_Z.popover, LAYER_Z.tour, LAYER_Z.toast];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("除 layer-tiers.ts 外,源码不手写 ≥ 1000 的 z 类或 zIndex", () => {
    const offenders = sourceFiles(SRC)
      .filter((file) => !file.endsWith("layer-tiers.ts"))
      .flatMap((file) => {
        const text = readFileSync(file, "utf8");
        const hits = text.match(/\bz-\[\d{4,}\]|zIndex:\s*\d{4,}/g) ?? [];
        return hits.map((hit) => `${relative(SRC, file)}: ${hit}`);
      });
    expect(offenders).toEqual([]);
  });
});
