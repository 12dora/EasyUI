// @vitest-environment happy-dom
/**
 * 用户风险:即时开关做成通栏长行,名称与开关对不上;长标签把列数挤乱;禁用 / 忙时仍能点。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { FORM_COLUMN_MIN, FORM_GRID_GAP_VAR } from "./form-grid-frame";
import { ToggleGrid, type ToggleGridItem } from "./toggle-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const ITEMS: ToggleGridItem[] = [
  { key: "collect", label: "采集阶段", description: "关闭后不再拉新任务", checked: true },
  { key: "parse", label: "解析", checked: false },
  { key: "index", label: "建索引", checked: true, disabled: true },
  { key: "export", label: "导出", checked: false, busy: true },
];

describe("ToggleGrid", () => {
  it("渲染名称、说明,并把 --form-col / --form-gap 写在根上", async () => {
    view = await mount(<ToggleGrid items={ITEMS} onChange={() => undefined} testId="stages" />);
    const root = byTestId(view.host, "stages");
    expect(root.getAttribute("data-part")).toBe("toggle-grid");
    expect(root.style.getPropertyValue("--form-col")).toBe(FORM_COLUMN_MIN);
    expect(root.style.getPropertyValue("--form-gap")).toBe(FORM_GRID_GAP_VAR.md);
    expect(root.textContent).toContain("采集阶段");
    expect(root.textContent).toContain("关闭后不再拉新任务");
    expect(root.textContent).toContain("解析");
    expect(byTestId(view.host, "stages-collect").getAttribute("aria-checked")).toBe("true");
    expect(byTestId(view.host, "stages-parse").getAttribute("aria-checked")).toBe("false");
  });

  it("onChange 回传 key 与切换后的值", async () => {
    const onChange = vi.fn();
    view = await mount(<ToggleGrid items={ITEMS} onChange={onChange} testId="stages" />);
    await click(byTestId(view.host, "stages-collect"));
    expect(onChange).toHaveBeenCalledWith("collect", false);
    await click(byTestId(view.host, "stages-parse"));
    expect(onChange).toHaveBeenCalledWith("parse", true);
  });

  it("disabled / busy 不可点;busy 用 aria-busy + aria-disabled,不用原生 disabled", async () => {
    const onChange = vi.fn();
    view = await mount(<ToggleGrid items={ITEMS} onChange={onChange} testId="stages" />);
    expect(byTestId(view.host, "stages-index").hasAttribute("disabled")).toBe(true);
    const busy = byTestId(view.host, "stages-export");
    expect(busy.hasAttribute("disabled")).toBe(false);
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.getAttribute("aria-disabled")).toBe("true");
    await click(byTestId(view.host, "stages-index"));
    await click(busy);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("切换后进入 busy:焦点留在开关上(不掉到 body)", async () => {
    const items = (busy: boolean): ToggleGridItem[] => [{ key: "export", label: "导出", checked: false, busy }];
    view = await mount(<ToggleGrid items={items(false)} onChange={() => undefined} testId="stages" />);
    const toggle = byTestId(view.host, "stages-export");
    toggle.focus();
    await view.rerender(<ToggleGrid items={items(true)} onChange={() => undefined} testId="stages" />);
    expect(document.activeElement).toBe(toggle);
  });

  it("缺省读屏名随 locale;aria-label 覆盖", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <ToggleGrid items={ITEMS.slice(0, 1)} onChange={() => undefined} testId="en" />
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "en").getAttribute("aria-label")).toBe("Toggles");
    await view.unmount();
    view = await mount(<ToggleGrid items={ITEMS.slice(0, 1)} onChange={() => undefined} aria-label="采集开关" testId="named" />);
    expect(byTestId(view.host, "named").getAttribute("aria-label")).toBe("采集开关");
  });
});
