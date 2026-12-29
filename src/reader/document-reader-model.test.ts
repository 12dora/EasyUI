/**
 * 用户风险:命中序号与阅读顺序不一致(「下一个」跳来跳去);宿主区间越界或乱序导致标错;
 * 从属权利要求缩进层级算错;第一次按「下一个」跳过了第 1 处。
 */
import { describe, expect, it } from "vitest";

import { claimLayout, collectHits, highlightKey, indexTranslation, noteOf, sidesOf, stepHit, type DocumentSection } from "./document-reader-model";

const SECTIONS: DocumentSection[] = [
  { key: "s", title: "说明书", paragraphs: [{ id: "p1", text: "散热器 radiator" }, { id: "p2", text: "无关段落" }, { id: "p3", text: "散热器" }] },
];
const TRANSLATION = indexTranslation([{ key: "s", title: "Description", paragraphs: [{ id: "p1", text: "radiator" }, { id: "p3", text: "radiator radiator" }] }]);

describe("collectHits", () => {
  it("对照模式按段落自上而下、同段先原文后译文编号", () => {
    const hits = collectHits({ sections: SECTIONS, translation: TRANSLATION, mode: "parallel", highlight: ["散热器", "radiator"] });
    expect(hits.total).toBe(6);
    expect(hits.paragraphOf).toEqual(["p1", "p1", "p1", "p3", "p3", "p3"]);
    expect(hits.byParagraph.get("translation:p1")?.map((hit) => hit.index)).toEqual([2]);
    expect(hits.byParagraph.get("original:p3")?.map((hit) => hit.index)).toEqual([3]);
  });

  it("宿主区间:排序、截到文字长度、丢弃空区间与越界区间", () => {
    const hits = collectHits({
      sections: SECTIONS,
      translation: new Map(),
      mode: "original",
      highlight: [
        { paragraphId: "p3", start: 1, end: 99 },
        { paragraphId: "p1", start: 4, end: 10 },
        { paragraphId: "p1", start: 0, end: 3 },
        { paragraphId: "p1", start: 5, end: 5 },
        { paragraphId: "p2", start: 40, end: 41 },
      ],
    });
    expect(hits.byParagraph.get("original:p1")?.map(({ start, end }) => [start, end])).toEqual([[0, 3], [4, 10]]);
    expect(hits.byParagraph.get("original:p3")?.[0]).toMatchObject({ start: 1, end: 3 });
    expect(hits.byParagraph.has("original:p2")).toBe(false);
    expect(hits.total).toBe(3);
  });

  it("宿主区间重叠的合并成一处再编号(首尾相接的不合并)", () => {
    const hits = collectHits({
      sections: SECTIONS,
      translation: new Map(),
      mode: "original",
      highlight: [
        { paragraphId: "p1", start: 4, end: 8 },
        { paragraphId: "p1", start: 0, end: 3 },
        { paragraphId: "p1", start: 6, end: 10 },
        { paragraphId: "p3", start: 0, end: 1 },
        { paragraphId: "p3", start: 1, end: 3 },
      ],
    });
    expect(hits.byParagraph.get("original:p1")?.map(({ start, end, index }) => [start, end, index])).toEqual([[0, 3, 0], [4, 10, 1]]);
    expect(hits.byParagraph.get("original:p3")?.map(({ start, end }) => [start, end])).toEqual([[0, 1], [1, 3]]);
    expect(hits.total).toBe(4);
  });

  it("空白关键词不算有命中", () => {
    expect(collectHits({ sections: SECTIONS, translation: TRANSLATION, mode: "original", highlight: ["  "] }).total).toBe(0);
  });
});

describe("claimLayout", () => {
  it("按引用链取层级(上限 3),显式号码优先", () => {
    const layout = claimLayout([
      { id: "a", kind: "claim", text: "" },
      { id: "b", kind: "claim", dependsOn: [1], text: "" },
      { id: "x", text: "说明" },
      { id: "c", kind: "claim", dependsOn: [2], text: "" },
      { id: "d", kind: "claim", dependsOn: [3], text: "" },
      { id: "e", kind: "claim", dependsOn: [4], text: "" },
      { id: "f", kind: "claim", claimNumber: 10, dependsOn: [1, 2], text: "" },
    ]);
    expect([...layout.values()].map(({ number, depth }) => [number, depth])).toEqual([[1, 0], [2, 1], [3, 2], [4, 3], [5, 3], [10, 2]]);
    expect(layout.has("x")).toBe(false);
  });
});

describe("stepHit / highlightKey", () => {
  it("未定位时下一个落在第 1 处、上一个落在最后一处;之后循环", () => {
    expect(stepHit(0, 5, 1, false)).toBe(0);
    expect(stepHit(0, 5, -1, false)).toBe(4);
    expect(stepHit(4, 5, 1, true)).toBe(0);
    expect(stepHit(0, 5, -1, true)).toBe(4);
    expect(stepHit(0, 0, 1, true)).toBe(0);
  });

  it("同内容同 key,不同内容不同 key", () => {
    expect(highlightKey(["a", "b"])).toBe(highlightKey(["a", "b"]));
    expect(highlightKey(["ab"])).not.toBe(highlightKey(["a", "b"]));
    expect(highlightKey([{ paragraphId: "p", start: 0, end: 1 }])).not.toBe(highlightKey([{ paragraphId: "p", start: 0, end: 1, side: "translation" }]));
    expect(highlightKey(undefined)).toBe("");
  });
});

describe("noteOf", () => {
  const original = { id: "p", text: "原文", notes: { original: { label: "OCR" }, translation: { label: "原文上的译文标注" } } };
  const translated = { id: "p", text: "译文", notes: { translation: { label: "待复核", tone: "warning" as const } } };

  it("原文侧读原文段落;译文侧先读译文段落,没有再读原文段落", () => {
    const [left, right] = sidesOf(original, translated, "parallel");
    expect(noteOf(original, translated, left!)?.label).toBe("OCR");
    expect(noteOf(original, translated, right!)?.label).toBe("待复核");
    expect(noteOf(original, { id: "p", text: "译文" }, right!)?.label).toBe("原文上的译文标注");
  });

  it("译文缺失(回落原文 / 暂无译文)时译文侧不标", () => {
    for (const mode of ["translation", "parallel"] as const) {
      const side = sidesOf(original, undefined, mode).find((entry) => entry.side === "translation")!;
      expect(noteOf(original, undefined, side)).toBeUndefined();
    }
  });
});
