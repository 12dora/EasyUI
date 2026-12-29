// @vitest-environment happy-dom
/**
 * 用户风险:带进来的检索关键词换了以后,自动定位用上一个词的命中翻错页;严格模式下同一个词连跳两处。
 * 直接挂 `usePdfFind`,记下每次翻页。
 */
import { StrictMode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { fakePdfjs, flush } from "./pdf-preview.test-support";
import type { PdfjsDocument } from "./pdfjs-like";
import { usePdfFind } from "./use-pdf-find";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe({ doc, initialQuery, onNavigate }: { doc: PdfjsDocument; initialQuery: string; onNavigate: (page: number) => void }) {
  const find = usePdfFind({ doc, enabled: true, initialQuery, onNavigate });
  return <span data-test-id="probe" data-index={find.index} data-revealed={String(find.revealed)} />;
}

async function loadDoc(): Promise<PdfjsDocument> {
  return fakePdfjs().getDocument({ url: "https://example.com/p.pdf" }).promise;
}

describe("usePdfFind 自动定位", () => {
  it("严格模式下每个带入的词只翻页一次;换词后翻到新词的命中,不用旧词的命中", async () => {
    const doc = await loadDoc();
    const onNavigate = vi.fn<(page: number) => void>();
    view = await mount(<StrictMode><Probe doc={doc} initialQuery="RADIATOR" onNavigate={onNavigate} /></StrictMode>);
    await flush();
    expect(onNavigate.mock.calls).toEqual([[3]]);
    await view.rerender(<StrictMode><Probe doc={doc} initialQuery="热管" onNavigate={onNavigate} /></StrictMode>);
    await flush();
    expect(onNavigate.mock.calls).toEqual([[3], [2]]);
  });

  it("第一次翻页的回调里宿主就换了带入的词:新词的命中出来后照样定位", async () => {
    const doc = await loadDoc();
    const pages: number[] = [];
    function Parent() {
      const [seed, setSeed] = useState("RADIATOR");
      const onNavigate = (page: number) => {
        pages.push(page);
        if (pages.length === 1) setSeed("热管");
      };
      return <Probe doc={doc} initialQuery={seed} onNavigate={onNavigate} />;
    }
    view = await mount(<StrictMode><Parent /></StrictMode>);
    await flush();
    expect(pages).toEqual([3, 2]);
  });
});
