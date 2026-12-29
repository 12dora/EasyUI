// @vitest-environment happy-dom
/**
 * 用户风险:重量换算(吨 / 万吨)漏判单位或误给非重量 —— 件数、体积出现「≈ 1.2 万吨」,
 * 或账号关掉「重量换算显示」后仍有提示;不传 `weight` / `readable` 时必须与以前的数量显示一模一样。
 */
import { afterEach, describe, expect, it } from "vitest";

import { AmountScaleProvider } from "../amount-scale";
import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MINUS_SIGN } from "../format";
import { UiLocaleProvider } from "../ui-locale";
import { WeightScaleProvider } from "../weight-scale";
import { Quantity } from "./quantity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function cell(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>('[data-part="quantity-cell"]');
  if (!el) throw new Error("quantity not rendered");
  return el;
}

function hintLine(): HTMLElement | null {
  return view?.host.querySelector<HTMLElement>('[data-part="quantity-readable"]') ?? null;
}

describe("Quantity", () => {
  it("数字 + 淡色小字单位,只写有效小数", async () => {
    view = await mount(<Quantity value="32000.000" unit="kg" testId="qty" />);
    expect(cell().textContent).toBe("32,000kg");
    expect(cell().dataset.testId).toBe("qty");
    expect(view.host.querySelector('[data-part="quantity-unit"]')?.className).toContain("text-ink-faint");
  });

  it("0 照常显示;无法解析显示占位且不带单位", async () => {
    view = await mount(<Quantity value={0} unit="吨" />);
    expect(view.host.querySelector('[data-part="quantity-value"]')?.textContent).toBe("0");
    await view.unmount();
    view = await mount(<Quantity value="abc" unit="吨" fallback="未填" />);
    expect(cell().textContent).toBe("未填");
    expect(cell().hasAttribute("data-fallback")).toBe(true);
  });
});

describe("Quantity readable", () => {
  it("below:数量下方一行弱化小字,放在 inline-grid 组里", async () => {
    view = await mount(<Quantity value={12_345} unit="kg" weight="kg" readable="below" testId="qty" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="quantity-group"]');
    expect(group?.dataset.testId).toBe("qty");
    expect(group?.className).toContain("inline-grid");
    expect(hintLine()?.textContent).toBe("≈ 12.35 吨");
    expect(hintLine()?.className).toContain("text-ink-faint");
    expect(hintLine()?.className.split(/\s+/)).toContain("font-normal");
    expect(cell().hasAttribute("title")).toBe(false);
    expect(cell().dataset.testId).toBeUndefined();
  });

  it("title:提示放进悬停 title,没有提示行", async () => {
    view = await mount(<Quantity value={1_234_500} weight="kg" readable="title" />);
    expect(cell().getAttribute("title")).toBe("≈ 1,235 吨");
    expect(hintLine()).toBeNull();
  });

  it("已是吨:不足 1 万吨没有提示,1 万吨起有", async () => {
    view = await mount(<Quantity value={9_999} unit="吨" weight="t" readable="below" />);
    expect(hintLine()).toBeNull();
    await view.unmount();
    view = await mount(<Quantity value={12_345} unit="吨" weight="t" readable="below" />);
    expect(hintLine()?.textContent).toBe("≈ 1.23 万吨");
  });

  it("不足 1 吨:与不传 readable 完全一样(没有组、testId 在数量上)", async () => {
    view = await mount(<Quantity value={999.99} weight="kg" readable="below" testId="qty" />);
    expect(hintLine()).toBeNull();
    expect(view.host.querySelector('[data-part="quantity-group"]')).toBeNull();
    expect(cell().dataset.testId).toBe("qty");
  });

  it("按显示出来的数量(已按小数位舍入)判断有无提示与「≈」", async () => {
    view = await mount(<Quantity value={999.996} decimals={2} weight="kg" readable="title" />);
    expect(cell().textContent).toBe("1,000");
    expect(cell().getAttribute("title")).toBe("1 吨");
    await view.unmount();
    view = await mount(<Quantity value={999.4} decimals={0} weight="kg" readable="title" />);
    expect(cell().hasAttribute("title")).toBe(false);
  });

  it("负数:减号在「≈」后", async () => {
    view = await mount(<Quantity value={-12_345} weight="kg" readable="title" />);
    expect(cell().getAttribute("title")).toBe(`≈ ${MINUS_SIGN}12.35 吨`);
  });

  it("没传 weight:非重量(件数 / 体积 / 里程)永远没有提示", async () => {
    view = await mount(
      <>
        <Quantity value={25_000_000} unit="件" decimals={0} readable="below" testId="count" />
        <Quantity value={25_000_000} unit="m³" readable="title" testId="cbm" />
      </>,
    );
    expect(hintLine()).toBeNull();
    expect(view.host.querySelector('[data-test-id="cbm"]')?.hasAttribute("title")).toBe(false);
    expect(view.host.querySelector('[data-part="quantity-group"]')).toBeNull();
  });

  it("没传 readable:有 weight 也没有提示", async () => {
    view = await mount(<Quantity value={12_345} weight="kg" />);
    expect(cell().hasAttribute("title")).toBe(false);
    expect(hintLine()).toBeNull();
  });
});

describe("Quantity readable × 账号偏好", () => {
  it("账号关了「重量换算显示」:两种模式都不显示提示", async () => {
    view = await mount(
      <WeightScaleProvider value={false} onChange={() => undefined}>
        <Quantity value={12_345} weight="kg" readable="below" testId="below" />
        <Quantity value={12_345} weight="kg" readable="title" testId="title" />
      </WeightScaleProvider>,
    );
    expect(hintLine()).toBeNull();
    expect(view.host.querySelector('[data-test-id="below"]')?.getAttribute("data-part")).toBe("quantity-cell");
    expect(view.host.querySelector('[data-test-id="title"]')?.hasAttribute("title")).toBe(false);
  });

  it("账号开着:照常显示", async () => {
    view = await mount(
      <WeightScaleProvider value onChange={() => undefined}>
        <Quantity value={12_345} weight="kg" readable="below" />
      </WeightScaleProvider>,
    );
    expect(hintLine()?.textContent).toBe("≈ 12.35 吨");
  });

  it("英文界面且没传 locale:不显示提示;显式 zh-CN 照常", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <Quantity value={12_345} weight="kg" readable="below" testId="ui" />
        <Quantity value={12_345} weight="kg" readable="title" locale="zh-CN" testId="zh" />
      </UiLocaleProvider>,
    );
    expect(hintLine()).toBeNull();
    expect(view.host.querySelector('[data-test-id="zh"]')?.getAttribute("title")).toBe("≈ 12.35 吨");
  });

  it("万/亿换算的开关不影响重量提示", async () => {
    // 两项偏好各存各的:只关金额那项时重量照常。
    view = await mount(
      <AmountScaleProvider value={false} onChange={() => undefined}>
        <Quantity value={12_345} weight="kg" readable="below" />
      </AmountScaleProvider>,
    );
    expect(hintLine()?.textContent).toBe("≈ 12.35 吨");
  });
});

function accessibleText(root: Node): string {
  if (root.nodeType === 3) return root.textContent ?? "";
  if (root.nodeType !== 1) return "";
  const el = root as HTMLElement;
  if (el.getAttribute("aria-hidden") === "true") return "";
  return Array.from(el.childNodes).map(accessibleText).join("");
}

describe("Quantity primary=readable & readable=inline", () => {
  it("primary=readable + readable=below:主文为吨(无≈,两位小数),次要为精确千克;读屏只念精确值一次", async () => {
    view = await mount(<Quantity value={1_234_567.89} unit="kg" weight="kg" decimals={2} primary="readable" readable="below" testId="qty" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="quantity-group"]')!;
    expect(group.dataset.testId).toBe("qty");
    expect(cell().textContent).toBe("1,234.57吨");
    expect(cell().getAttribute("aria-hidden")).toBe("true");
    expect(cell().className).toContain("select-none");
    expect(hintLine()?.textContent).toBe("1,234,567.89\u00a0kg");
    expect(hintLine()?.hasAttribute("aria-hidden")).toBe(false);
    expect(accessibleText(group)).toBe("1,234,567.89\u00a0kg");
  });

  it("未传 unit 时,primary=readable 次要精确值与读屏默认补上 weight 单位", async () => {
    view = await mount(<Quantity value={12_345} weight="kg" primary="readable" readable="below" testId="qty" />);
    expect(cell().textContent).toBe("12.35吨");
    expect(hintLine()?.textContent).toBe("12,345\u00a0kg");
    expect(accessibleText(view.host.querySelector('[data-part="quantity-group"]')!)).toBe("12,345\u00a0kg");
  });

  it("primary=readable + readable=inline / title:负数与悬停完整值正确,读屏只念精确值一次", async () => {
    view = await mount(<Quantity value={-12_345} unit="kg" weight="kg" primary="readable" readable="inline" testId="i" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="quantity-group"]')!;
    expect(group.dataset.readable).toBe("inline");
    expect(group.getAttribute("title")).toBe(`${MINUS_SIGN}12,345\u00a0kg`);
    expect(cell().textContent).toBe(`${MINUS_SIGN}12.35吨`);
    expect(accessibleText(group)).toBe(`${MINUS_SIGN}12,345\u00a0kg`);
    await view.unmount();
    view = await mount(<Quantity value={12_345} unit="kg" weight="kg" primary="readable" readable="title" />);
    expect(cell().getAttribute("title")).toBe("12,345\u00a0kg");
    expect(cell().querySelector('[aria-hidden="true"]')?.textContent).toBe("12.35吨");
    expect(accessibleText(cell())).toBe("12,345\u00a0kg");
  });

  it("不足阈值、无 weight、WeightScaleProvider 关闭或英文界面时只显示精确值", async () => {
    view = await mount(
      <>
        <Quantity value={820} unit="kg" weight="kg" primary="readable" readable="below" testId="small" />
        <Quantity value={25_000} unit="件" primary="readable" readable="below" testId="pcs" />
      </>,
    );
    expect(hintLine()).toBeNull();
    expect(view.host.querySelector('[data-test-id="small"]')?.textContent).toBe("820kg");
    expect(view.host.querySelector('[data-test-id="pcs"]')?.textContent).toBe("25,000件");
    await view.unmount();
    view = await mount(
      <WeightScaleProvider value={false} onChange={() => undefined}>
        <Quantity value={12_345} unit="kg" weight="kg" primary="readable" readable="below" testId="off" />
      </WeightScaleProvider>,
    );
    expect(hintLine()).toBeNull();
    expect(view.host.querySelector('[data-test-id="off"]')?.textContent).toBe("12,345kg");
  });
});
