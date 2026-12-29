/**
 * PdfPreview 行为测试共用的假 pdf.js:每页有文字项、`TextLayer` 把文字项画成 span(不排版)。
 * 文件名含 test-support,不进发布包。
 */
import { act } from "react";

import type { PdfjsLike, PdfjsPage, PdfjsTextLayerParams } from "./index";

/** 每页的文字项(第 2 页「散热器」跨两项、字间有换行)。 */
export const PAGE_TEXT: Record<number, { str: string; hasEOL?: boolean }[]> = {
  1: [{ str: "一种均热板" }],
  2: [{ str: "热管散热", hasEOL: true }, { str: "器模组" }],
  3: [{ str: "散热器 与 RADIATOR" }],
};

export class FakeTextLayer {
  textDivs: HTMLElement[] = [];
  constructor(private readonly params: PdfjsTextLayerParams) {}
  render() {
    const content = this.params.textContentSource as { items: { str?: string }[] };
    for (const item of content.items) {
      if (item.str === undefined) continue;
      const span = document.createElement("span");
      span.textContent = item.str;
      this.textDivs.push(span);
      this.params.container.append(span);
    }
    return Promise.resolve();
  }
  cancel() {}
}

export interface FakeOptions {
  numPages?: number;
  /** 各页 scale 1 下的宽(缺省 600)。 */
  widths?: Record<number, number>;
  /** 各页 scale 1 下的高(缺省 宽 × 1.4)。 */
  heights?: Record<number, number>;
  /** 每次 `getTextContent` 调用(计数用)。 */
  onTextContent?: (page: number) => void;
}

export function fakePage(n: number, options: FakeOptions = {}): PdfjsPage {
  const width = options.widths?.[n] ?? 600;
  const height = options.heights?.[n] ?? width * 1.4;
  return {
    getViewport: ({ scale }) => ({ width: width * scale, height: height * scale, scale }),
    render: () => ({ promise: Promise.resolve(), cancel: () => undefined }),
    getTextContent: () => {
      options.onTextContent?.(n);
      return Promise.resolve({ items: PAGE_TEXT[n] ?? [] });
    },
  };
}

export function fakePdfjs(options: FakeOptions | number = {}): PdfjsLike {
  const opts = typeof options === "number" ? { numPages: options } : options;
  const numPages = opts.numPages ?? 3;
  return {
    getDocument: () => ({ promise: Promise.resolve({ numPages, getPage: (n: number) => Promise.resolve(fakePage(n, opts)) }), destroy: () => undefined }),
    TextLayer: FakeTextLayer,
  };
}

/** 让异步链(取页、取字、分批提交)走完:每轮一个 act + 一个微任务。 */
export async function flush(rounds = 30) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}
