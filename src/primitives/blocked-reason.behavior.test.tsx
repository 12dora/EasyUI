// @vitest-environment happy-dom
/**
 * 用户风险:受阻动作的原因只在点击时 toast,悬停用户与读屏用户读不到;「⋯」菜单里同一动作却有 `title`。
 * 行内动作 / Button 受阻时与菜单项同一原因:`title` + `aria-describedby` 指向视觉隐藏文本,点击 toast 保留。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ActionMenu } from "./action-menu";
import { Button } from "./button";
import { InlineActionButton } from "./inline-action-parts";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const REASON = "已结案的客户不能归档";

function describedText(node: HTMLElement): string | undefined {
  const id = node.getAttribute("aria-describedby");
  return id ? node.ownerDocument.getElementById(id)?.textContent ?? undefined : undefined;
}

describe("受阻原因的悬停与读屏可达", () => {
  it("行内动作:title 与 aria-describedby 都是原因,按钮文字不含原因,仍保持 aria-disabled", async () => {
    view = await mount(<InlineActionButton item={{ key: "a", label: "归档", onSelect: () => undefined, blockedReason: REASON, testId: "a" }} />);
    const node = byTestId(view.host, "a");
    expect(node.getAttribute("title")).toBe(REASON);
    expect(describedText(node)).toBe(REASON);
    expect(node.getAttribute("aria-disabled")).toBe("true");
    expect(node.textContent).toBe("归档");
    const hidden = node.nextElementSibling as HTMLElement | null;
    expect(hidden?.getAttribute("data-part")).toBe("button-blocked-reason");
    expect(hidden?.getAttribute("aria-hidden")).toBe("true");
    expect(hidden?.className).toContain("easy-visually-hidden");
  });

  it("与「⋯」菜单里同一动作同一原因", async () => {
    view = await mount(
      <>
        <InlineActionButton item={{ key: "a", label: "归档", onSelect: () => undefined, blockedReason: REASON, testId: "a" }} />
        <ActionMenu items={[{ key: "a", label: "归档", reason: REASON }]} testId="row" />
      </>,
    );
    await click(byTestId(view.host, "row"));
    const menuItem = document.querySelector<HTMLElement>("[role='menuitem'][data-blocked='true']");
    expect(menuItem?.getAttribute("title")).toBe(REASON);
    expect(byTestId(view.host, "a").getAttribute("title")).toBe(menuItem?.getAttribute("title"));
  });

  it("Button 链接模式同样带 title 与 aria-describedby;宿主 title 优先、宿主 aria-describedby 保留", async () => {
    view = await mount(
      <>
        <Button href="#/x" blockedReason={REASON} testId="link">去</Button>
        <Button blockedReason={REASON} title="宿主提示" aria-describedby="host-hint" testId="own">去</Button>
      </>,
    );
    const link = byTestId(view.host, "link");
    expect(link.getAttribute("title")).toBe(REASON);
    expect(describedText(link)).toBe(REASON);
    const own = byTestId(view.host, "own");
    expect(own.getAttribute("title")).toBe("宿主提示");
    expect(own.getAttribute("aria-describedby")?.split(" ")[0]).toBe("host-hint");
    expect(own.getAttribute("aria-describedby")?.split(" ")).toHaveLength(2);
  });

  it("没有受阻(无原因 / disabled / busy)时不加 title、aria-describedby 与隐藏文本", async () => {
    view = await mount(
      <>
        <Button testId="plain">去</Button>
        <Button disabled blockedReason={REASON} testId="dis">去</Button>
        <Button busy blockedReason={REASON} testId="busy">去</Button>
      </>,
    );
    for (const id of ["plain", "dis", "busy"]) {
      const node = byTestId(view.host, id);
      expect(node.hasAttribute("title")).toBe(false);
      expect(node.hasAttribute("aria-describedby")).toBe(false);
    }
    expect(view.host.querySelector("[data-part='button-blocked-reason']")).toBeNull();
  });
});
