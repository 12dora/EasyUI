/**
 * 类型回归:pdfjs-dist 5.x 的模块对象(及其文档 / 页 / TextLayer)必须能直接当 `PdfjsLike` 传给 PdfPreview,
 * 宿主不写适配层。确保 5.x 的 `render({ canvas: HTMLCanvasElement | null })` 与 `TextLayer` 构造参数
 * 直接满足 `PdfjsLike`,无需包一层结构适配。
 * 只用 `import type`:运行期不加载 pdf.js;真正的检查在 `tsc -p tsconfig.type-tests.json`。
 * pdfjs-dist 只为本文件列在 devDependencies(库运行期不依赖它,宿主注入)。
 */
import type * as PdfjsDist from "pdfjs-dist";
import type * as PdfjsLegacy from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { PdfjsDocument, PdfjsLike, PdfjsPage, PdfjsRenderParams, PdfjsTextLayerClass } from "./index";

type LegacyModule = typeof PdfjsLegacy;
type RealDocument = Awaited<ReturnType<LegacyModule["getDocument"]>["promise"]>;
type RealPage = Awaited<ReturnType<RealDocument["getPage"]>>;

describe("pdfjs-dist 5.7 直接满足 PdfjsLike", () => {
  it("模块对象、文档、页、TextLayer 都可直接赋值", () => {
    expectTypeOf<LegacyModule>().toExtend<PdfjsLike>();
    expectTypeOf<typeof PdfjsDist>().toExtend<PdfjsLike>();
    expectTypeOf<RealDocument>().toExtend<PdfjsDocument>();
    expectTypeOf<RealPage>().toExtend<PdfjsPage>();
    expectTypeOf<LegacyModule["TextLayer"]>().toExtend<PdfjsTextLayerClass>();
  });

  it("render 参数:canvas 可缺省、可为 null(4.x 只给 canvasContext,5.x 给 canvas)", () => {
    const typeOnly = (context: CanvasRenderingContext2D) => {
      const legacy: PdfjsRenderParams = { canvasContext: context, viewport: { width: 1, height: 1 } };
      const modern: PdfjsRenderParams = { canvas: null, canvasContext: context, viewport: { width: 1, height: 1 } };
      return [legacy, modern];
    };
    expect(typeof typeOnly).toBe("function");
  });
});
