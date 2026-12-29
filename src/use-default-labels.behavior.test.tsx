// @vitest-environment happy-dom
/**
 * 用户风险:宿主传内联 `labels={{ … }}`,文案对象每次渲染都是新的,下游按身份比较的 memo 全部失效
 * (外壳侧栏、表格工具栏随无关状态重渲)。浅相等时必须沿用上一次的对象;值或语言真变了必须换新。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "./enterprise/behavior-test-utils";
import type { BilingualLabels } from "./label-locale";
import type { DataTableLabels } from "./table/data-table";
import { TABLE_CARDS_LABEL_CATALOG, tableCardsLabelsOf, tableLabelsOf } from "./table/table-labels";
import { useTableLabels } from "./table/use-table-labels";
import { useDefaultLabels } from "./use-default-labels";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface DemoLabels {
  save: string;
  cancel: string;
}

const CATALOG: BilingualLabels<DemoLabels> = {
  name: "demo",
  "zh-CN": { save: "保存", cancel: "取消" },
  en: { save: "Save", cancel: "Cancel" },
};

let view: MountedView | null = null;
const seen: object[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  seen.length = 0;
});

function DefaultProbe({ labels, locale }: { labels?: Partial<DemoLabels>; locale?: string }) {
  seen.push(useDefaultLabels(CATALOG, labels, locale));
  return null;
}

function TableProbe({ labels, locale }: { labels?: Partial<DataTableLabels>; locale?: string }) {
  seen.push(useTableLabels(labels, locale));
  return null;
}

function last(offset = 1): object {
  return seen[seen.length - offset];
}

describe("useDefaultLabels 身份稳定", () => {
  it("内联字面量浅相等:跨重渲返回同一个对象", async () => {
    view = await mount(<DefaultProbe labels={{ save: "提交" }} />);
    await view.rerender(<DefaultProbe labels={{ save: "提交" }} />);
    expect(last()).toBe(last(2));
    expect(last()).toEqual({ save: "提交", cancel: "取消" });
  });

  it("没有覆盖:直接是目录里那一份", async () => {
    view = await mount(<DefaultProbe />);
    await view.rerender(<DefaultProbe />);
    expect(last()).toBe(CATALOG["zh-CN"]);
  });

  it("文案值变化或语言变化:换新对象", async () => {
    view = await mount(<DefaultProbe labels={{ save: "提交" }} />);
    await view.rerender(<DefaultProbe labels={{ save: "确定" }} />);
    expect(last()).not.toBe(last(2));
    expect(last()).toEqual({ save: "确定", cancel: "取消" });
    await view.rerender(<DefaultProbe labels={{ save: "确定" }} locale="en" />);
    expect(last()).toEqual({ save: "确定", cancel: "Cancel" });
  });

  it("多给 / 少给一个键:换新对象", async () => {
    view = await mount(<DefaultProbe labels={{ save: "提交" }} />);
    await view.rerender(<DefaultProbe labels={{ save: "提交", cancel: "放弃" }} />);
    expect(last()).toEqual({ save: "提交", cancel: "放弃" });
    await view.rerender(<DefaultProbe labels={{ save: "提交" }} />);
    expect(last()).toEqual({ save: "提交", cancel: "取消" });
  });
});

describe("表格文案身份稳定", () => {
  it("tableLabelsOf 无覆盖:同一语言返回同一个缓存对象,不带 cards / dateRange", () => {
    const zh = tableLabelsOf(undefined, "zh-CN");
    expect(tableLabelsOf(null, "zh-CN")).toBe(zh);
    expect(tableLabelsOf(undefined, "en")).not.toBe(zh);
    expect(tableLabelsOf(undefined, "en-US")).toBe(tableLabelsOf(undefined, "en"));
    expect(zh.cards).toBeUndefined();
    expect(zh.dateRange).toBeUndefined();
    expect(zh.search).toBe("搜索");
  });

  it("共享的缺省文案对象是冻结的:改它不会串到其他表格", () => {
    const en = tableLabelsOf(undefined, "en");
    expect(Object.isFrozen(en)).toBe(true);
    expect(Object.isFrozen(tableCardsLabelsOf(undefined, "zh-CN"))).toBe(true);
    expect(() => {
      (en as { total: string }).total = "Sum";
    }).toThrow(TypeError);
    expect(tableLabelsOf(undefined, "en").total).toBe("Total");
  });

  it("tableCardsLabelsOf 无覆盖:返回目录里那一份;有覆盖照常合并", () => {
    expect(tableCardsLabelsOf(undefined, "en")).toBe(TABLE_CARDS_LABEL_CATALOG.en);
    const custom = tableCardsLabelsOf({ sort: "排序方式" }, "zh-CN");
    expect(custom).toEqual({ ...TABLE_CARDS_LABEL_CATALOG["zh-CN"], sort: "排序方式" });
  });

  it("useTableLabels:内联覆盖浅相等时同一个对象,值或语言变化时换新", async () => {
    view = await mount(<TableProbe labels={{ empty: "暂无记录" }} />);
    await view.rerender(<TableProbe labels={{ empty: "暂无记录" }} />);
    expect(last()).toBe(last(2));
    await view.rerender(<TableProbe labels={{ empty: "没有记录" }} />);
    expect(last()).not.toBe(last(2));
    expect((last() as DataTableLabels).empty).toBe("没有记录");
    await view.rerender(<TableProbe labels={{ empty: "没有记录" }} locale="en" />);
    expect((last() as DataTableLabels).search).toBe("Search");
  });
});
