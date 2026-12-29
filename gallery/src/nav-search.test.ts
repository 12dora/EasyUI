import { describe, expect, it } from "vitest";

import { GALLERY_DEV_STORAGE_KEY, parseGalleryHash, resolveDevMode } from "./demo";
import { filterGroups, pageMatches } from "./nav-search";
import { DEFAULT_PAGE_ID, GALLERY_GROUPS, GALLERY_PAGES, galleryPagesByGroup, resolveDocUrl, resolveSourceUrl } from "./registry";

const MAINTAINER_IDS = ["alignment-audits", "layers-probe", "watermark-lab", "demo", "provider", "clock", "async-data", "row-spacing"];

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("陈列站导航搜索与注册表", () => {
  it("按标题、概述、id、组件名过滤", () => {
    const groups = galleryPagesByGroup();
    const byCover = filterGroups(groups, "diffrows").flatMap((g) => g.pages.map((p) => p.id));
    expect(byCover).toContain("diff-rows");
    expect(filterGroups(groups, "变更对照").flatMap((g) => g.pages.map((p) => p.id))).toContain("diff-rows");
    expect(filterGroups(groups, "hotkeys").flatMap((g) => g.pages.map((p) => p.id))).toContain("hotkeys");
    expect(filterGroups(groups, "省、市、区县").flatMap((g) => g.pages.map((p) => p.id))).toContain("region-cascader");
    expect(filterGroups(groups, "  ")).toHaveLength(groups.length);
    expect(filterGroups(groups, "zzz-none")).toEqual([]);
  });

  it("空查询匹配全部", () => {
    expect(pageMatches({ id: "a", title: "甲", group: "基础", covers: [], load: async () => ({ default: () => null }) }, "")).toBe(true);
  });

  it("按用途分组顺序排列且默认首屏为示例应用", () => {
    expect(GALLERY_GROUPS).toEqual(["概览", "应用外壳", "布局", "表单", "表格", "数据展示", "图表", "反馈", "文档与文件", "企业功能", "基础"]);
    expect(DEFAULT_PAGE_ID).toBe("showcase");
    expect(GALLERY_PAGES[0]?.id).toBe("showcase");
    expect(galleryPagesByGroup().map((g) => g.group)).toEqual([...GALLERY_GROUPS]);
  });

  it("维护者页默认不在导航与搜索中，开启 dev 后可见", () => {
    const visibleIds = galleryPagesByGroup().flatMap((g) => g.pages.map((p) => p.id));
    for (const id of MAINTAINER_IDS) {
      expect(visibleIds, `${id} 不应出现在访客导航`).not.toContain(id);
    }
    const devIds = galleryPagesByGroup({ includeMaintainer: true }).flatMap((g) => g.pages.map((p) => p.id));
    for (const id of MAINTAINER_IDS) {
      expect(devIds, `${id} 在 dev 模式下应可见`).toContain(id);
    }
    expect(GALLERY_PAGES.filter((p) => p.maintainer).map((p) => p.id).sort()).toEqual([...MAINTAINER_IDS].sort());
  });

  it("?dev=1 在本次访问的 sessionStorage 内保持生效", () => {
    const storage = memoryStorage();
    expect(resolveDevMode("", new URLSearchParams(), storage)).toBe(false);
    expect(resolveDevMode("?dev=1", new URLSearchParams(), storage)).toBe(true);
    expect(storage.getItem(GALLERY_DEV_STORAGE_KEY)).toBe("1");
    expect(resolveDevMode("", new URLSearchParams(), storage)).toBe(true);
    expect(resolveDevMode("", parseGalleryHash("#/card?dev=0").params, storage)).toBe(false);
    expect(resolveDevMode("", new URLSearchParams(), storage)).toBe(false);
    expect(resolveDevMode("", parseGalleryHash("#/card?dev=1").params, storage)).toBe(true);
  });

  it("解析文档与源码 GitHub 链接", () => {
    expect(resolveDocUrl("#card-家族")).toBe("https://github.com/12dora/EasyUI/blob/main/docs/COMPONENTS.md#card-家族");
    expect(resolveDocUrl("docs/CHARTS.md")).toBe("https://github.com/12dora/EasyUI/blob/main/docs/CHARTS.md");
    expect(resolveSourceUrl("card")).toBe("https://github.com/12dora/EasyUI/blob/main/gallery/src/pages/card.tsx");
  });
});
