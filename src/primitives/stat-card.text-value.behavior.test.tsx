// @vitest-environment happy-dom
/**
 * 用户风险:部门 / 客户名这类文本值放进统计卡后按 26px 指标排版、窄卡里被硬裁;
 * 数值层不能收缩时,长值会撑出卡片。纯 class 契约,在这里钉住。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { StatCard } from "./stat-card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  installReducedMotion(true);
  view = await mount(node);
  return view;
}

function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("StatCard 数值排版", () => {
  it("数值层、过渡层、数值行都可收缩(min-w-0)", async () => {
    const { host } = await render(<StatCard label="应收余额" value={12_345_000} unit="元" testId="kpi" />);
    const card = byTestId(host, "kpi");
    const value = partOf(card, "value");
    expect(value.className.split(/\s+/)).toContain("min-w-0");
    expect((value.firstElementChild as HTMLElement).className.split(/\s+/)).toContain("min-w-0");
    expect(partOf(card, "value-line").className.split(/\s+/)).toContain("min-w-0");
  });

  it("文本值(valueVariant=text):16px 单行省略(TruncatedText),不再带 title,不用 text-stat", async () => {
    const name = "华东区重点客户与渠道运营部";
    const { host } = await render(<StatCard label="所属部门" value={name} valueVariant="text" testId="dept" />);
    const number = partOf(byTestId(host, "dept"), "value-number");
    const classes = number.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["truncate", "min-w-0", "font-sans", "text-section-title", "leading-7", "max-md:leading-6", "font-semibold", "text-ink"]));
    expect(classes).not.toContain("text-stat");
    expect(classes).not.toContain("tabular-nums");
    // 全文改由 TruncatedText 只在真被截断时用浮层给出;没截断(happy-dom 不排版)时不可聚焦。
    expect(number.hasAttribute("title")).toBe(false);
    expect(number.hasAttribute("tabindex")).toBe(false);
    expect(number.getAttribute("data-variant")).toBe("text");
  });

  it("缺省 metric:字符串值(如 1.2%)仍是 text-stat,不带 title", async () => {
    const { host } = await render(<StatCard label="退货率" value="1.2%" testId="rate" />);
    const number = partOf(byTestId(host, "rate"), "value-number");
    expect(number.className.split(/\s+/)).toContain("text-stat");
    expect(number.hasAttribute("title")).toBe(false);
  });
});
