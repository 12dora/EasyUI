// @vitest-environment happy-dom
/**
 * 用户风险:提交失败却不知道错在哪、错的字段在屏幕外。汇总必须被读屏播报、点一项就直达字段。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { focusFieldById, FormErrorSummary } from "./form-error-summary";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const toField = (id: string, message: string) => ({ onSelect: (reduced: boolean) => focusFieldById(id, reduced), message });
const ERRORS = [toField("f-name", "请填写客户名称"), toField("f-amount", "金额须大于 0")];

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

function Form({ errors, focusKey }: { errors: typeof ERRORS; focusKey?: number }) {
  return (
    <div>
      <FormErrorSummary title="提交失败" errors={errors} focusKey={focusKey} testId="summary" />
      <input id="f-name" />
      <input id="f-amount" />
    </div>
  );
}

describe("FormErrorSummary", () => {
  it("无错误时不渲染", async () => {
    view = await mount(<Form errors={[]} />);
    expect(view.host.querySelector('[data-part="form-error-summary"]')).toBeNull();
  });

  it("渲染区域标签、标题与每条错误,不重复 role=alert", async () => {
    view = await mount(<Form errors={ERRORS} />);
    const root = view.host.querySelector('[data-test-id="summary"]');
    const title = root?.querySelector('[data-part="title"]');
    expect(root?.getAttribute("role")).toBeNull();
    expect(root?.getAttribute("aria-labelledby")).toBe(title?.id);
    expect(title?.tagName).toBe("H2");
    expect(title?.textContent).toBe("提交失败");
    const links = root?.querySelectorAll('[data-part="link"]') ?? [];
    expect(links).toHaveLength(2);
    expect(links[1]?.textContent).toBe("金额须大于 0");
  });

  it("从无到有时焦点移到标题,之后增减不再抢焦点", async () => {
    view = await mount(<Form errors={[]} />);
    await view.rerender(<Form errors={ERRORS} />);
    const title = view.host.querySelector<HTMLElement>('[data-part="title"]');
    expect(title?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(title);
    view.host.querySelector<HTMLInputElement>("#f-name")?.focus();
    await view.rerender(<Form errors={ERRORS.slice(0, 1)} />);
    expect(document.activeElement?.id).toBe("f-name");
  });

  it("点击条目聚焦字段并居中滚动", async () => {
    view = await mount(<Form errors={ERRORS} />);
    const field = view.host.querySelector<HTMLInputElement>("#f-amount");
    if (!field) throw new Error("missing field");
    const scroll = vi.fn();
    field.scrollIntoView = scroll;
    const links = view.host.querySelectorAll('[data-part="link"]');
    await click(links[1] as Element);
    expect(document.activeElement).toBe(field);
    expect(scroll).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
  });

  it("reduced motion 下滚动不用动画", async () => {
    installReducedMotion(true);
    view = await mount(<Form errors={ERRORS} />);
    const field = view.host.querySelector<HTMLInputElement>("#f-name");
    if (!field) throw new Error("missing field");
    const scroll = vi.fn();
    field.scrollIntoView = scroll;
    await click(view.host.querySelector('[data-part="link"]') as Element);
    expect(scroll).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
  });

  it("MotionPolicy none / motion=none 下滚动同样不用动画", async () => {
    view = await mount(
      <>
        <MotionPolicy level="none">
          <FormErrorSummary title="提交失败" errors={[toField("f-a", "甲")]} testId="policy" />
        </MotionPolicy>
        <FormErrorSummary title="提交失败" errors={[toField("f-b", "乙")]} motion="none" testId="prop" />
        <input id="f-a" />
        <input id="f-b" />
      </>,
    );
    for (const [id, testId] of [["f-a", "policy"], ["f-b", "prop"]] as const) {
      const field = view.host.querySelector<HTMLInputElement>(`#${id}`)!;
      const scroll = vi.fn();
      field.scrollIntoView = scroll;
      await click(view.host.querySelector(`[data-test-id="${testId}"] [data-part="link"]`) as Element);
      expect(scroll).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
    }
  });

  it("onSelect 收到按动效偏好解出的 reduced;无 onSelect 的条目是纯文字,label 作粗体前缀", async () => {
    const select = vi.fn();
    view = await mount(
      <FormErrorSummary
        title="提交失败"
        errors={[
          { onSelect: select, message: "甲" },
          { label: "令牌", message: "已失效" },
        ]}
      />,
    );
    const items = view.host.querySelectorAll("[data-part='item']");
    expect(items[1]?.querySelector("button")).toBeNull();
    expect(items[1]?.textContent).toBe("令牌 已失效");
    await click(items[0]?.querySelector("button") as Element);
    expect(select).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenCalledWith(false);
  });

  it("autoFocus=false:出现时不聚焦标题", async () => {
    view = await mount(<FormErrorSummary title="提交失败" errors={ERRORS} autoFocus={false} />);
    expect(document.activeElement).not.toBe(view.host.querySelector("[data-part='title']"));
  });

  it("字段不存在时点击不报错", async () => {
    view = await mount(<FormErrorSummary title="提交失败" errors={[toField("nope", "缺失")]} />);
    await click(view.host.querySelector('[data-part="link"]') as Element);
    expect(view.host.textContent).toContain("缺失");
  });

  it("focusKey 变化且有错误时重新聚焦标题", async () => {
    view = await mount(<Form errors={ERRORS} focusKey={1} />);
    view.host.querySelector<HTMLInputElement>("#f-name")?.focus();
    await view.rerender(<Form errors={ERRORS} focusKey={2} />);
    expect(document.activeElement).toBe(view.host.querySelector('[data-part="title"]'));
  });

  it("headingLevel 控制标题层级;重复条目不冲突", async () => {
    const dup = [ERRORS[0], ERRORS[0]] as typeof ERRORS;
    view = await mount(<FormErrorSummary title="提交失败" errors={dup} headingLevel={3} />);
    expect(view.host.querySelector('[data-part="title"]')?.tagName).toBe("H3");
    expect(view.host.querySelectorAll('[data-part="item"]')).toHaveLength(2);
  });
});
