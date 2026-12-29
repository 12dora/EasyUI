// @vitest-environment happy-dom
/**
 * 用户风险:`./watermark/react` 首屏又把 antd `Watermark` 静态带回来(只开隐水印 / 全关的页面也付 antd 的体积);
 * 按需加载期间覆盖层一直 `aria-busy`、打印纸面永远等不到落定;打开明水印后水印不出现。
 * antd 部分(visible-mark)换成记录「是否被求值」的桩。
 */
import { readFileSync } from "node:fs";

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";

const { markEvaluated } = vi.hoisted(() => ({ markEvaluated: vi.fn() }));

vi.mock("./visible-mark", () => {
  markEvaluated();
  return {
    VisibleMark: ({ onDrawn }: { onDrawn: () => void }) => <button type="button" data-test-id="mark-stub" onClick={onDrawn} />,
  };
});

import { EasyWatermark } from "./easy-watermark";
import { DEFAULT_WATERMARK_SETTINGS } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identity = { name: "王小明" };
const OFF = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: false, invisibleEnabled: false };
const ON = { ...OFF, visibleEnabled: true };

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 等按需分包揭示(冷加载要经模块转换,轮询真实时间)。 */
async function waitForMark(rounds = 100): Promise<HTMLElement | null> {
  for (let round = 0; round < rounds; round += 1) {
    const found = document.querySelector<HTMLElement>("[data-test-id='mark-stub']");
    if (found) return found;
    await settle(20);
  }
  return null;
}

describe("明水印 antd 部分按需加载", () => {
  it("首屏模块不静态引入 visible-mark", () => {
    for (const file of ["./easy-watermark.tsx", "./react.ts", "./visible-mark-loader.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).not.toMatch(/^import\s+(?!type\b)[^;]*from\s+"\.\/visible-mark"/m);
      expect(source, file).not.toMatch(/^export\s+(?!type\b)[^;]*from\s+"\.\/visible-mark"/m);
    }
  });

  it("明水印关闭时不加载;打开后加载并揭示,画好前 aria-busy、画好后撤掉", async () => {
    view = await mount(<EasyWatermark settings={OFF} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
    await settle(50);
    expect(markEvaluated).not.toHaveBeenCalled();
    expect(document.querySelector("[data-test-id='wm-visible']")).toBeNull();

    await view.rerender(<EasyWatermark settings={ON} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
    const layer = document.querySelector<HTMLElement>("[data-test-id='wm-visible']")!;
    expect(layer.getAttribute("aria-busy")).toBe("true");
    const stub = await waitForMark();
    expect(stub).not.toBeNull();
    expect(markEvaluated).toHaveBeenCalledTimes(1);
    expect(layer.getAttribute("aria-busy")).toBe("true");
    await act(async () => stub!.click());
    expect(layer.hasAttribute("aria-busy")).toBe(false);
  });

  it("加载过一次后再挂载同步可用(不再闪空)", async () => {
    view = await mount(<EasyWatermark settings={ON} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
    expect(document.querySelector("[data-test-id='mark-stub']")).not.toBeNull();
  });
});
