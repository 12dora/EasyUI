// @vitest-environment happy-dom
/**
 * 用户风险(单据表头 / 运单):小写车牌只在失焦后才变大写;能打出超长车牌,只看到格式错误。
 * 规则:按键即转大写(光标不动);所有编辑经同一入口,超出长度上限的整次不收、保留原值,删短总是允许。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Harness, inputOf, valueOf } from "./plate-input-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("PlateInput upper-case and length limit", () => {
  it("keeps the caret where the user types when a letter is upper-cased", async () => {
    view = await mount(<Harness initial="浙A12345" />);
    const input = inputOf();
    await act(async () => input.focus());
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "Ab12345");
    input.setSelectionRange(2, 2);
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(input.value).toBe("AB12345");
    expect(input.selectionStart).toBe(2);
  });

  it("an edit that would exceed the length limit is refused as a whole (value unchanged); deleting is always allowed", async () => {
    view = await mount(<Harness initial="浙AD12345" />);
    await act(async () => inputOf().focus());
    await fill(inputOf(), "AD9123456");
    expect(inputOf().value).toBe("AD12345");
    expect(valueOf()).toBe("浙AD12345");
    await fill(inputOf(), "AD1234");
    expect(valueOf()).toBe("浙AD1234");
  });

  it("a longer legacy value can still be shortened character by character", async () => {
    view = await mount(<Harness initial="浙AD1234567" />);
    await act(async () => inputOf().focus());
    await fill(inputOf(), "AD123456");
    expect(valueOf()).toBe("浙AD123456");
  });

  it("host maxLength only lowers the limit (whole value incl. province)", async () => {
    view = await mount(<Harness initial="浙" maxLength={7} />);
    await act(async () => inputOf().focus());
    await fill(inputOf(), "AD12345");
    expect(valueOf()).toBe("浙");
    await fill(inputOf(), "A12345");
    expect(valueOf()).toBe("浙A12345");
  });

  it("a candidate over the limit is not picked (checked on the exact string it would emit)", async () => {
    view = await mount(<Harness maxLength={7} options={["浙AD12345"]} />);
    await act(async () => inputOf().focus());
    await settle();
    await click(byTestId(document.body, "plate-option"));
    expect(valueOf()).toBe("");
  });

  it("an IME composition is measured against the committed value: a composed character over the limit is refused", async () => {
    view = await mount(<Harness initial="浙AD12345" />);
    const input = inputOf();
    await act(async () => input.focus());
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
    setter?.call(input, "AD12345挂");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "挂" }));
    });
    expect(valueOf()).toBe("浙AD12345");
    expect(input.value).toBe("AD12345");
  });
});
