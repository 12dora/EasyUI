import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { GALLERY_EXEMPT, GALLERY_PAGES } from "./registry";

/*
 * 陈列站覆盖率:api-surface.json 里每个 `component` 导出都必须出现在某页的 `covers` 中,
 * 或在 GALLERY_EXEMPT 里写明原因。只 import 注册表元数据,不加载任何页面。
 */

type ApiSurface = { entries: Record<string, Record<string, string>> };

const SURFACE_PATH = fileURLToPath(new URL("../../api-surface.json", import.meta.url));

function readSurface(): ApiSurface {
  return JSON.parse(readFileSync(SURFACE_PATH, "utf8")) as ApiSurface;
}

/** 所有入口里分类为 component 的导出名(去重、排序)。 */
// `./primitives/*`、`./antd/*` 展开出的逐文件深层入口只为 API 快照服务,其中的内部零件(行、图标、上下文)
// 不单独陈列;陈列覆盖只看各入口桶文件导出的组件。
const DEEP_ENTRY = /^\.\/(primitives|antd)\//;

function componentExports(surface: ApiSurface): string[] {
  const names = new Set<string>();
  for (const [entry, exports] of Object.entries(surface.entries)) {
    if (DEEP_ENTRY.test(entry)) continue;
    for (const [name, kind] of Object.entries(exports)) {
      if (kind === "component") names.add(name);
    }
  }
  return [...names].sort();
}

function coveredNames(): Set<string> {
  return new Set(GALLERY_PAGES.flatMap((page) => page.covers));
}

function allExportNames(surface: ApiSurface): Set<string> {
  return new Set(Object.values(surface.entries).flatMap((exports) => Object.keys(exports)));
}

describe("gallery registry", () => {
  it("page ids are unique kebab-case", () => {
    const ids = GALLERY_PAGES.map((page) => page.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("every exemption has a reason", () => {
    for (const [name, reason] of Object.entries(GALLERY_EXEMPT)) {
      expect(reason.trim(), `${name} 缺少豁免原因`).not.toBe("");
    }
  });
});

describe("gallery coverage", () => {
  it("api-surface.json exists", () => {
    expect(existsSync(SURFACE_PATH), "缺少 api-surface.json:先运行 pnpm api:surface").toBe(true);
  });

  it("every component export has a gallery page", () => {
    const covered = coveredNames();
    const missing = componentExports(readSurface()).filter((name) => !covered.has(name) && !(name in GALLERY_EXEMPT));
    expect(missing, `以下组件没有陈列页(在 registry.ts 的 covers 里登记,或写入 GALLERY_EXEMPT):\n${missing.join("\n")}`).toEqual([]);
  });

  it("covers and exemptions only name real exports", () => {
    const known = allExportNames(readSurface());
    const stale = [...coveredNames(), ...Object.keys(GALLERY_EXEMPT)].filter((name) => !known.has(name));
    expect(stale, `以下名称不在公共导出中(已改名或删除?):\n${stale.join("\n")}`).toEqual([]);
  });
});
