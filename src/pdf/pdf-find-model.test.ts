/**
 * 用户风险:PDF 抽出的中文字间夹空格 / 换行,查「散热器」找不到;全角、大小写不同就漏;
 * 命中跨文字项时高亮落错项或错位;上一个 / 下一个第一次就跳过了第 1 处。
 */
import { describe, expect, it } from "vitest";

import { compactText, findInDocument, findInPage, pageTextOf, stepMatch, type PdfPageText } from "./pdf-find-model";

function page(items: string[], eol: boolean[] = items.map(() => false)): PdfPageText {
  return { items, eol };
}

describe("compactText", () => {
  it("中日韩字符旁的空白去掉,其余连续空白记一个空格,并记下原文下标", () => {
    const { text, origin } = compactText("  散 热\n器  heat \n pipe ");
    expect(text).toBe("散热器heat pipe");
    expect(origin[0]).toBe(2);
    expect(origin[2]).toBe(6);
    expect(text.charAt(7)).toBe(" ");
  });
});

describe("pageTextOf", () => {
  it("跳过标记内容项,保留换行标记", () => {
    const text = pageTextOf({ items: [{ type: "beginMarkedContent" }, { str: "技术说明", hasEOL: true }, { str: "书" }, { type: "endMarkedContent" }] });
    expect(text).toEqual({ items: ["技术说明", "书"], eol: [true, false] });
  });
});

describe("findInPage", () => {
  it("跨行、跨文字项的中文命中拆成逐项的段", () => {
    const hits = findInPage(page(["一种散热", "器模组"], [true, false]), 3, "散热器");
    expect(hits).toEqual([{ page: 3, segments: [{ item: 0, start: 2, end: 4 }, { item: 1, start: 0, end: 1 }] }]);
  });

  it("全角 / 大小写折叠;查询词里的空白同样压缩", () => {
    const hits = findInPage(page(["Copper RADI", "ATOR 与 ｒａｄｉａｔｏｒ"]), 1, "radi ator");
    expect(hits).toHaveLength(0);
    expect(findInPage(page(["Copper RADI", " ATOR 与 ｒａｄｉａｔｏｒ"]), 1, "radi  ator")).toHaveLength(1);
    expect(findInPage(page(["ｒａｄｉａｔｏｒ 与 Radiator"]), 1, "RADIATOR").map((hit) => hit.segments[0])).toEqual([
      { item: 0, start: 0, end: 8 },
      { item: 0, start: 11, end: 19 },
    ]);
  });

  it("空查询无命中", () => {
    expect(findInPage(page(["散热器"]), 1, "  ")).toEqual([]);
  });
});

describe("findInDocument / stepMatch", () => {
  it("按页序汇总,未抽出的页跳过", () => {
    const hits = findInDocument([page(["散热器"]), undefined, page(["散热器 散热器"])], "散热器");
    expect(hits.map((hit) => hit.page)).toEqual([1, 3, 3]);
  });

  it("未定位时下一个落在第 1 处、上一个落在最后一处;之后循环", () => {
    expect(stepMatch(3, 5, 1, false)).toBe(0);
    expect(stepMatch(0, 5, -1, false)).toBe(4);
    expect(stepMatch(4, 5, 1, true)).toBe(0);
    expect(stepMatch(0, 0, -1, true)).toBe(0);
  });
});
