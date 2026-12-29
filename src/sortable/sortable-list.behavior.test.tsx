// @vitest-environment happy-dom
/**
 * 用户风险:纵向列表(流程步骤、字段顺序)拖不动、键盘用户无法排序、读屏不知道拿起 / 放下了没有;
 * 减弱动效时列表项仍在晃动;停用时没有原因;宿主自绘行接不上同一套拖拽。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Dialog } from "../primitives/dialog";
import { SortableList, SortableScope, reorderKeys, useSortableRow } from "./index";
import { displacementOf, startDrag } from "./sortable-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Item {
  id: string;
  name: string;
}

const ITEMS: Item[] = [
  { id: "a", name: "甲" },
  { id: "b", name: "乙" },
  { id: "c", name: "丙" },
];

let view: MountedView | null = null;
let reorder = vi.fn();

beforeEach(() => {
  reorder = vi.fn();
  installReducedMotion(false);
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

type ListExtra = Partial<Parameters<typeof SortableList<Item>>[0]>;

function list(extra: ListExtra = {}): ReactNode {
  return (
    <SortableList<Item>
      testId="l"
      items={ITEMS}
      itemKey={(item) => item.id}
      renderItem={(item) => <span>{item.name}</span>}
      onReorder={reorder}
      locale="zh-CN"
      compact={false}
      {...extra}
    />
  );
}

async function render(node: ReactNode): Promise<HTMLElement> {
  view = await mount(node);
  return view.host;
}

const itemOf = (host: HTMLElement, key: string) => host.querySelector<HTMLElement>(`li[data-row-key='${key}']`) as HTMLElement;
const handleOf = (host: HTMLElement, key: string) => byTestId(host, `l-sort-handle-${key}`);
const liveText = (host: HTMLElement) => byTestId(host, "l-sort-live").textContent?.trim();

async function fire(element: Element, event: Event): Promise<void> {
  await act(async () => {
    element.dispatchEvent(event);
  });
}

const key = (element: Element, value: string) => fire(element, new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));

function pointer(type: string, clientY: number): Event {
  const Ctor = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
  return new Ctor(type, { bubbles: true, cancelable: true, button: 0, clientY, pointerId: 1 } as PointerEventInit);
}

/** happy-dom 不排版:第 i 项 = [48i, 48i + 40](行距 8)。 */
function layoutItems(host: HTMLElement): void {
  host.querySelectorAll<HTMLElement>("li[data-row-key]").forEach((row, index) => {
    const top = index * 48;
    Object.defineProperty(row, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top, bottom: top + 40, left: 0, right: 100, width: 100, height: 40, x: 0, y: top, toJSON: () => ({}) }),
    });
  });
}

describe("SortableList — 指针与键盘", () => {
  it("越过 4px 才拿起;动效全开时其余项让位,抬起回调 onReorder 并去掉位移", async () => {
    const host = await render(list());
    layoutItems(host);
    const handle = handleOf(host, "a");
    await fire(handle, pointer("pointerdown", 20));
    await fire(handle, pointer("pointermove", 22));
    expect(itemOf(host, "a").getAttribute("data-sort-state")).toBeNull();
    await fire(handle, pointer("pointermove", 110));
    expect(itemOf(host, "a").getAttribute("data-sort-state")).toBe("dragging");
    expect(itemOf(host, "a").style.transform).toBe("translate3d(0, 96px, 0)");
    expect(itemOf(host, "b").style.transform).toBe("translate3d(0, -48px, 0)");
    expect(itemOf(host, "c").style.transform).toBe("translate3d(0, -48px, 0)");
    expect(itemOf(host, "a").className).toContain("shadow-raised");
    await fire(handle, pointer("pointerup", 110));
    expect(reorder).toHaveBeenCalledWith("a", "c", "after");
    expect(itemOf(host, "b").getAttribute("style")).toBeNull();
    expect(liveText(host)).toBe("已放到第 3 位");
  });

  it("键盘拿起 / 移动 / 放下,每步播报;Esc 取消不回调", async () => {
    const host = await render(list());
    const handle = handleOf(host, "c");
    await key(handle, " ");
    expect(handle.getAttribute("aria-pressed")).toBe("true");
    expect(liveText(host)).toContain("已拿起，当前第 3 位");
    await key(handle, "ArrowUp");
    expect(liveText(host)).toBe("已移到第 2 位");
    expect(itemOf(host, "b").getAttribute("data-sort-state")).toBe("before");
    await key(handle, "Escape");
    expect(liveText(host)).toBe("已取消排序");
    expect(reorder).not.toHaveBeenCalled();
    await key(handle, "Enter");
    await key(handle, "ArrowUp");
    await key(handle, "Enter");
    expect(reorder).toHaveBeenCalledWith("c", "b", "before");
  });
});

describe("SortableList — 减弱动效", () => {
  it("系统减少动态:不位移,只画插入线", async () => {
    installReducedMotion(true);
    const host = await render(list());
    const handle = handleOf(host, "a");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    expect(itemOf(host, "b").getAttribute("style")).toBeNull();
    expect(itemOf(host, "b").getAttribute("data-sort-state")).toBe("after");
    expect(itemOf(host, "b").className).toContain("shadow-[inset_0_-2px_0_0_rgb(var(--amber))]");
    expect(itemOf(host, "a").className).toContain("opacity-50");
  });

  it("MotionPolicy subtle 与 motion=\"none\" 同样不位移", async () => {
    for (const node of [<MotionPolicy key="p" level="subtle">{list()}</MotionPolicy>, list({ motion: "none" })]) {
      const host = await render(node);
      const handle = handleOf(host, "a");
      await key(handle, " ");
      await key(handle, "ArrowDown");
      expect(itemOf(host, "b").getAttribute("style")).toBeNull();
      await view?.unmount();
      view = null;
    }
  });
});

describe("SortableList — 停用与紧凑版式", () => {
  it("disabled + 原因:拖柄 aria-disabled、读屏描述原因,不拿起", async () => {
    const host = await render(list({ disabled: true, disabledReason: "保存中" }));
    const handle = handleOf(host, "a");
    expect(handle.getAttribute("aria-disabled")).toBe("true");
    expect(handle.getAttribute("title")).toBe("保存中");
    const id = handle.getAttribute("aria-describedby");
    expect(id && document.getElementById(id)?.textContent).toBe("保存中");
    await key(handle, " ");
    expect(handle.getAttribute("aria-pressed")).toBe("false");
  });

  it("紧凑版式:上移 / 下移替代拖柄,首尾禁用一个方向", async () => {
    const host = await render(list({ compact: true }));
    expect(host.querySelector("[data-part='sort-handle']")).toBeNull();
    expect((byTestId(host, "l-sort-up-a") as HTMLButtonElement).disabled).toBe(true);
    await click(byTestId(host, "l-sort-down-a"));
    expect(reorder).toHaveBeenCalledWith("a", "b", "after");
    expect(liveText(host)).toBe("已移到第 2 位");
  });

  it("英文文案与 labels 覆盖", async () => {
    const host = await render(list({ locale: "en", labels: { dragHandle: "Reorder" } }));
    expect(handleOf(host, "a").getAttribute("aria-label")).toBe("Reorder");
    expect(handleOf(host, "a").getAttribute("aria-roledescription")).toBe("drag handle");
  });
});

function CustomRow({ id }: { id: string }) {
  const row = useSortableRow(id);
  return (
    <div {...row.rowProps} data-test-id={`row-${id}`}>
      <span role="button" tabIndex={0} {...row.handleProps}>
        ⋮
      </span>
      {id}
    </div>
  );
}

describe("useSortableRow — 宿主自绘行", () => {
  it("同一套拖柄属性与落点", async () => {
    const host = await render(
      <SortableScope onReorder={reorder} testId="g" locale="zh-CN">
        <div>
          {["x", "y"].map((id) => (
            <CustomRow key={id} id={id} />
          ))}
        </div>
      </SortableScope>,
    );
    const handle = byTestId(host, "g-sort-handle-x");
    expect(handle.getAttribute("aria-roledescription")).toBe("排序手柄");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    await key(handle, " ");
    expect(reorder).toHaveBeenCalledWith("x", "y", "after");
  });

  it("不在 SortableScope 内使用会报错", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(render(<CustomRow id="x" />)).rejects.toThrow("useSortableRow");
    spy.mockRestore();
  });
});

describe("排序模型", () => {
  it("reorderKeys 与上移位移", () => {
    expect(reorderKeys(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    const rects = [
      { top: 0, bottom: 40 },
      { top: 48, bottom: 88 },
      { top: 96, bottom: 136 },
    ];
    const drag = { ...startDrag(["a", "b", "c"], rects, "c", "keyboard"), index: 0 };
    expect(displacementOf(drag, "c")).toBe(-96);
    expect(displacementOf(drag, "a")).toBe(48);
    expect(displacementOf(drag, "b")).toBe(48);
    expect(displacementOf(null, "a")).toBe(0);
  });
});

function DialogHost({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <Dialog
      open={open}
      title="字段顺序"
      testId="dlg"
      onClose={() => {
        onClose();
        setOpen(false);
      }}
    >
      {list()}
    </Dialog>
  );
}

describe("SortableList — 对话框里的 Esc(层栈)", () => {
  it("键盘拿起后第一次 Esc 只取消拖拽,对话框仍开;第二次 Esc 才关对话框", async () => {
    const close = vi.fn();
    await render(<DialogHost onClose={close} />);
    const handle = handleOf(document.body, "a");
    await key(handle, " ");
    expect(handle.getAttribute("aria-pressed")).toBe("true");
    await key(handle, "Escape");
    expect(handle.getAttribute("aria-pressed")).toBe("false");
    expect(liveText(document.body)).toBe("已取消排序");
    expect(close).not.toHaveBeenCalled();
    await key(handle, "Escape");
    expect(close).toHaveBeenCalledTimes(1);
    expect(reorder).not.toHaveBeenCalled();
  });
});
