import { describe, expect, it } from "vitest";

import { galleryPagesByGroup } from "./registry";
import { filterGroups, pageMatches } from "./nav-search";

describe("陈列站导航搜索", () => {
  it("按标题、id、组件名过滤", () => {
    const groups = galleryPagesByGroup();
    const byCover = filterGroups(groups, "diffrows").flatMap((g) => g.pages.map((p) => p.id));
    expect(byCover).toContain("diff-rows");
    expect(filterGroups(groups, "变更对照").flatMap((g) => g.pages.map((p) => p.id))).toContain("diff-rows");
    expect(filterGroups(groups, "hotkeys").flatMap((g) => g.pages.map((p) => p.id))).toContain("hotkeys");
    expect(filterGroups(groups, "  ")).toHaveLength(groups.length);
    expect(filterGroups(groups, "zzz-none")).toEqual([]);
  });

  it("空查询匹配全部", () => {
    expect(pageMatches({ id: "a", title: "甲", group: "基础", covers: [], load: async () => ({ default: () => null }) }, "")).toBe(true);
  });

});
