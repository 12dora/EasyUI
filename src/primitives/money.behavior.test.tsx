// @vitest-environment happy-dom
/**
 * 用户风险:金额列错位、0 与缺失值混淆、紧凑金额丢失完整值、汇率说明打乱右对齐。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { AmountScaleProvider } from "../amount-scale";
import { UiLocaleProvider } from "../ui-locale";
import { MINUS_SIGN } from "../format";
import { Money } from "./money";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function money(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>('[data-part="money"]');
  if (!el) throw new Error("money not rendered");
  return el;
}

describe("Money", () => {
  it("renders tabular, nowrap text with two decimals by default", async () => {
    view = await mount(<Money value="1234.5" />);
    expect(money().textContent).toBe("1,234.50");
    expect(money().className).toContain("tabular-nums");
    expect(money().className).toContain("whitespace-nowrap");
    expect(money().dataset.sign).toBe("positive");
    expect(money().className).not.toContain("text-ink-faint");
  });

  it("applies currency, decimals, locale and className", async () => {
    view = await mount(<Money value={1234} currency="CNY" decimals={0} locale="zh-CN" className="font-medium" />);
    expect(money().textContent).toBe("¥1,234");
    expect(money().className).toContain("font-medium");
  });

  it("compact shows 万 and puts the full value in title", async () => {
    view = await mount(<Money value="1234567" compact />);
    expect(money().textContent).toBe("123.46万");
    expect(money().getAttribute("title")).toBe("1,234,567.00");
  });

  it("compact below the smallest unit has no title", async () => {
    view = await mount(<Money value={8500} compact />);
    expect(money().textContent).toBe("8,500.00");
    expect(money().hasAttribute("title")).toBe(false);
  });

  it("negative uses MINUS_SIGN, no colour, data-sign=negative", async () => {
    view = await mount(<Money value={-12.3} />);
    expect(money().textContent).toBe(`${MINUS_SIGN}12.30`);
    expect(money().dataset.sign).toBe("negative");
    expect(money().className).not.toMatch(/signal|evergreen/);
  });

  it("sign=always prefixes + on positives only", async () => {
    view = await mount(<Money value={5} sign="always" />);
    expect(money().textContent).toBe("+5.00");
    await view.unmount();
    view = null;
    view = await mount(<Money value={0} sign="always" />);
    expect(money().textContent).toBe("0.00");
    expect(money().dataset.sign).toBe("zero");
  });

  it("zero shows by default; rounds tiny negatives to zero", async () => {
    view = await mount(<Money value={-0.001} />);
    expect(money().textContent).toBe("0.00");
    expect(money().dataset.sign).toBe("zero");
  });

  it("正负零按十进制舍入判断:5e-7 六位小数是 0.000001,不算 0(与显示同一套舍入)", async () => {
    view = await mount(<Money value={5e-7} decimals={6} zero="fallback" />);
    expect(money().textContent).toBe("0.000001");
    expect(money().dataset.sign).toBe("positive");
    await view.rerender(<Money value={-5e-7} decimals={6} zero="fallback" />);
    expect(money().textContent).toBe(`${MINUS_SIGN}0.000001`);
    expect(money().dataset.sign).toBe("negative");
  });

  it("zero=fallback renders the faint fallback", async () => {
    view = await mount(<Money value="0" zero="fallback" fallback="-" />);
    expect(money().textContent).toBe("-");
    expect(money().className).toContain("text-ink-faint");
    expect(money().hasAttribute("data-sign")).toBe(false);
  });

  it.each([null, undefined, "", "abc", Number.NaN])("invalid %s renders the fallback", async (value) => {
    view = await mount(<Money value={value} />);
    expect(money().textContent).toBe("—");
    expect(money().className).toContain("text-ink-faint");
  });

  it("fxNote inline wraps in a baseline group", async () => {
    view = await mount(<Money value={710} fxNote="按 7.10 折算" testId="amt" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="money-group"]');
    expect(group?.className).toContain("items-baseline");
    expect(group?.getAttribute("data-test-id")).toBe("amt");
    const note = view.host.querySelector('[data-part="money-fx-note"]');
    expect(note?.textContent).toBe("按 7.10 折算");
    expect(note?.className).toContain("text-caption");
    expect(note?.className).toContain("text-ink-faint");
  });

  it("fxNote below stacks and aligns to end", async () => {
    view = await mount(<Money value={710} fxNote="按 7.10 折算" fxNotePlacement="below" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="money-group"]');
    expect(group?.className).toContain("flex-col");
    expect(group?.className).toContain("items-end");
  });

  it("fallback output drops the fxNote", async () => {
    view = await mount(<Money value={0} zero="fallback" fxNote="按 7.10 折算" />);
    expect(view.host.querySelector('[data-part="money-group"]')).toBeNull();
    expect(view.host.querySelector('[data-part="money-fx-note"]')).toBeNull();
    expect(view.host.textContent).toBe("—");
  });

  it("testId lands on the amount without fxNote", async () => {
    view = await mount(<Money value={1} testId="amt" />);
    expect(money().getAttribute("data-test-id")).toBe("amt");
    expect(view.host.querySelector('[data-part="money-group"]')).toBeNull();
  });

  it("unit follows the amount in muted text and is part of the readable text", async () => {
    view = await mount(<Money value={12.5} currency="USD" unit="/kg" />);
    const unit = money().querySelector('[data-part="money-unit"]');
    expect(unit?.className).toContain("text-ink-faint");
    expect(money().textContent).toBe("$12.50/kg");
  });

  it("unit is omitted on the fallback placeholder", async () => {
    view = await mount(<Money value={null} unit="/kg" />);
    expect(money().textContent).toBe("—");
  });

  it("decimals as a function receives currency and value", async () => {
    const decimals = (currency: string | undefined) => (currency === "USD" ? 4 : 2);
    view = await mount(<Money value={1.23456} currency="USD" decimals={decimals} />);
    expect(money().textContent).toBe("$1.2346");
  });
});

describe("Money readable", () => {
  it("readable below adds a muted magnitude line inside a grid group", async () => {
    view = await mount(<Money value={123_456} readable="below" testId="amt" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="money-group"]');
    expect(group?.dataset.testId).toBe("amt");
    expect(group?.className).toContain("inline-grid");
    const hint = view.host.querySelector<HTMLElement>('[data-part="money-readable"]');
    expect(hint?.textContent).toBe("≈12.3万");
    expect(hint?.className).toContain("text-ink-faint");
    expect(group?.textContent).toBe("123,456.00≈12.3万");
    expect(money().hasAttribute("title")).toBe(false);
  });

  it("readable below: the hint line resets font weight instead of inheriting a bold wrapper", async () => {
    view = await mount(<Money value={123_456} readable="below" className="font-semibold" testId="amt" />);
    expect(view.host.querySelector<HTMLElement>('[data-part="money-group"]')?.className).toContain("font-semibold");
    const hint = view.host.querySelector<HTMLElement>('[data-part="money-readable"]');
    expect(hint?.className.split(/\s+/)).toContain("font-normal");
  });

  it("readable below without a hint renders exactly the plain amount", async () => {
    view = await mount(<Money value={9_999.99} readable="below" testId="amt" />);
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(view.host.querySelector('[data-part="money-group"]')).toBeNull();
    expect(money().dataset.testId).toBe("amt");
  });

  it("readable below keeps the fxNote", async () => {
    view = await mount(<Money value={1_100_000} readable="below" fxNote="按 7.10 折算" fxNotePlacement="below" />);
    const parts = Array.from(view.host.querySelectorAll<HTMLElement>('[data-part="money-group"] [data-part]')).map((el) => el.dataset.part);
    expect(parts).toEqual(["money", "money-fx-note", "money-readable"]);
  });

  it("readable title puts the hint into the title", async () => {
    view = await mount(<Money value={-11_234_567} readable="title" />);
    expect(money().getAttribute("title")).toBe(`≈${MINUS_SIGN}1,123万`);
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
  });

  it("readable judges presence and ≈ against the shown (rounded) amount", async () => {
    view = await mount(<Money value={9_999.995} readable="title" />);
    expect(money().textContent).toBe("10,000.00");
    expect(money().getAttribute("title")).toBe("1万");
    await view.unmount();
    view = await mount(<Money value={125_000.4} decimals={0} readable="title" />);
    expect(money().getAttribute("title")).toBe("12.5万");
    await view.unmount();
    view = await mount(<Money value={9_999.4} decimals={0} readable="title" />);
    expect(money().hasAttribute("title")).toBe(false);
  });

  it("sign=always prefixes + on the hint too", async () => {
    view = await mount(<Money value={123_456} sign="always" readable="below" />);
    expect(view.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("+≈12.3万");
  });

  it("readable is ignored when compact is on", async () => {
    view = await mount(<Money value={1_234_567} compact readable="below" />);
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(money().getAttribute("title")).toBe("1,234,567.00");
  });
});

describe("Money readable × 账号偏好", () => {
  it("账号关了「万/亿换算显示」:两种模式都不显示提示", async () => {
    view = await mount(
      <AmountScaleProvider value={false} onChange={() => undefined}>
        <Money value={123_456} readable="below" testId="below" />
        <Money value={123_456} readable="title" testId="title" />
      </AmountScaleProvider>,
    );
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="below"]')?.getAttribute("data-part")).toBe("money");
    expect(view.host.querySelector('[data-test-id="title"]')?.hasAttribute("title")).toBe(false);
  });

  it("英文界面(UiLocaleProvider)且没传 locale:不显示提示;显式 zh-CN 照常", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <Money value={123_456} readable="below" testId="ui" />
        <Money value={123_456} readable="title" locale="zh-CN" testId="zh" />
      </UiLocaleProvider>,
    );
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="zh"]')?.getAttribute("title")).toBe("≈12.3万");
  });

  it("账号开着:照常显示", async () => {
    view = await mount(
      <AmountScaleProvider value onChange={() => undefined}>
        <Money value={123_456} readable="below" />
      </AmountScaleProvider>,
    );
    expect(view.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("≈12.3万");
  });
});

/** 模拟读屏看到的文字:跳过 aria-hidden="true" 的子树。 */
function accessibleText(root: Node): string {
  if (root.nodeType === 3) return root.textContent ?? "";
  if (root.nodeType !== 1) return "";
  const el = root as HTMLElement;
  if (el.getAttribute("aria-hidden") === "true") return "";
  return Array.from(el.childNodes).map(accessibleText).join("");
}

describe("Money primary=readable & readable=inline", () => {
  it("primary=readable + readable=below:主文为万/亿(无≈),次要为精确值;读屏只念精确值一次", async () => {
    view = await mount(<Money value={123_456_789.5} primary="readable" readable="below" testId="amt" className="text-signal-ink" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="money-group"]')!;
    expect(group.dataset.testId).toBe("amt");
    expect(group.className).toContain("text-signal-ink");
    expect(money().textContent).toBe("1.23亿");
    expect(money().getAttribute("aria-hidden")).toBe("true");
    const secondary = view.host.querySelector<HTMLElement>('[data-part="money-readable"]')!;
    expect(secondary.textContent).toBe("123,456,789.50");
    expect(secondary.hasAttribute("aria-hidden")).toBe(false);
    expect(accessibleText(group)).toBe("123,456,789.50");
  });

  it("primary=readable + readable=inline:同基线组,悬停带精确值;primary=exact 时次要隐藏于读屏", async () => {
    view = await mount(<Money value={-123_456_789.5} currency="CNY" primary="readable" readable="inline" testId="r" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="money-group"]')!;
    expect(group.dataset.readable).toBe("inline");
    expect(group.className).toContain("items-baseline");
    expect(group.className).toContain("flex-wrap");
    expect(group.getAttribute("title")).toBe(`${MINUS_SIGN}¥123,456,789.50`);
    expect(money().textContent).toBe(`${MINUS_SIGN}¥1.23亿`);
    expect(money().dataset.sign).toBe("negative");
    expect(accessibleText(group)).toBe(`${MINUS_SIGN}¥123,456,789.50`);
    await view.unmount();
    view = await mount(<Money value={123_456} readable="inline" testId="e" />);
    const exactGroup = view.host.querySelector<HTMLElement>('[data-part="money-group"]')!;
    expect(exactGroup.dataset.readable).toBe("inline");
    expect(view.host.querySelector('[data-part="money-readable"]')?.getAttribute("aria-hidden")).toBe("true");
    expect(accessibleText(exactGroup)).toBe("123,456.00");
  });

  it("primary=readable + readable=title(或省略 readable):主文为万/亿,精确值在 title 与 sr-only", async () => {
    view = await mount(<Money value={123_456_789.5} sign="always" primary="readable" readable="title" testId="t" />);
    expect(money().getAttribute("title")).toBe("+123,456,789.50");
    expect(money().querySelector('[aria-hidden="true"]')?.textContent).toBe("+1.23亿");
    expect(accessibleText(money())).toBe("+123,456,789.50");
    await view.unmount();
    view = await mount(<Money value={123_456_789.5} primary="readable" />);
    expect(money().getAttribute("title")).toBe("123,456,789.50");
    expect(accessibleText(money())).toBe("123,456,789.50");
  });

  it("不足 1 万、零值、占位时只显示精确值或占位,不出第二行", async () => {
    view = await mount(
      <>
        <Money value={9_999.99} primary="readable" readable="below" testId="small" />
        <Money value={0} primary="readable" readable="below" testId="zero" />
        <Money value={null} primary="readable" readable="below" testId="empty" />
      </>,
    );
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="small"]')?.textContent).toBe("9,999.99");
    expect(view.host.querySelector('[data-test-id="zero"]')?.textContent).toBe("0.00");
    expect(view.host.querySelector('[data-test-id="empty"]')?.textContent).toBe("—");
  });

  it("AmountScaleProvider 关闭或英文界面时,primary=readable 退回精确值", async () => {
    view = await mount(
      <AmountScaleProvider value={false} onChange={() => undefined}>
        <Money value={123_456_789.5} currency="CNY" primary="readable" readable="below" testId="off" />
      </AmountScaleProvider>,
    );
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="off"]')?.textContent).toBe("¥123,456,789.50");
    await view.unmount();
    view = await mount(
      <UiLocaleProvider locale="en">
        <Money value={123_456_789.5} primary="readable" readable="inline" testId="en" />
      </UiLocaleProvider>,
    );
    expect(view.host.querySelector('[data-part="money-readable"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="en"]')?.textContent).toBe("123,456,789.50");
  });

  it("万档主值保留 1 位小数(1,234.5万),ReactNode 单位保留在次要值与读屏,inline + fxNotePlacement=below 纵向成组", async () => {
    view = await mount(<Money value={12_345_000} unit={<span>/年</span>} primary="readable" readable="below" testId="u" />);
    expect(money().textContent).toBe("1,234.5万/年");
    expect(money().className).toContain("select-none");
    expect(view.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("12,345,000.00/年");
    expect(accessibleText(view.host.querySelector('[data-part="money-group"]')!)).toBe("12,345,000.00/年");
    await view.unmount();

    view = await mount(<Money value={12_345_000} unit={<span>/年</span>} primary="readable" readable="title" />);
    expect(accessibleText(money())).toBe("12,345,000.00/年");
    expect(money().querySelector('[aria-hidden="true"]')?.className).toContain("select-none");
    await view.unmount();

    view = await mount(<Money value={123_456_789.5} primary="readable" readable="inline" fxNote="按 7.10 折算" fxNotePlacement="below" />);
    const group = view.host.querySelector<HTMLElement>('[data-part="money-group"]')!;
    expect(group.children).toHaveLength(2);
    expect(group.firstElementChild?.className).toContain("flex-col");
    expect(group.firstElementChild?.querySelector('[data-part="money-fx-note"]')?.textContent).toBe("按 7.10 折算");
  });
});
