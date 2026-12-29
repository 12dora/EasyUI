// @vitest-environment happy-dom
/**
 * 用户风险:删一行时整行瞬间消失、下面的行跳上来;删错行(key 不稳导致输入串行);删完焦点丢到页首;
 * 超过上限还能加;窄容器里字段挤成一排。这里钉住 RepeatableRows 的增删、退场、焦点、上限与排版契约。
 */
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Harness, rowKeys, type Clause } from "./repeatable-rows.test-harness";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 宿主只认自己的改动:组件的 onChange 一律不接受;外部按钮改字段、删行。 */
function RejectingHarness() {
  const [items, setItems] = useState<Clause[]>([{ id: "a", word: "螺栓" }, { id: "b", word: "垫片" }]);
  return (
    <>
      <Harness items={items} onChange={() => undefined} />
      <button type="button" data-test-id="rename" onClick={() => setItems((rows) => rows.map((row) => ({ ...row, word: `${row.word}!` })))}>
        rename
      </button>
      <button type="button" data-test-id="drop-a" onClick={() => setItems((rows) => rows.filter((row) => row.id !== "a"))}>
        drop
      </button>
    </>
  );
}

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

describe("RepeatableRows 排版与 testId", () => {
  it("每行 testId 按 key,删除钮读屏名带行号,根节点自身是 workspace 容器", async () => {
    view = await mount(<Harness />);
    expect(byTestId(view.host, "clauses").className).toContain("easy-workspace");
    expect(byTestId(view.host, "clauses-row-a")).toBeTruthy();
    expect(byTestId(view.host, "clauses-row-b-word")).toBeTruthy();
    expect(byTestId(view.host, "clauses-remove-b").getAttribute("aria-label")).toBe("删除第 2 行");
    expect(byTestId(view.host, "clauses-add").textContent).toBe("再加一行");
  });

  it("columns 写进行内字段的 --easy-repeatable-cols,宽档 class 为完整字面量;窄档单列", async () => {
    view = await mount(<Harness columns="8rem minmax(0,1fr)" wrapAt="md" />);
    const fields = byTestId(view.host, "clauses-row-a").querySelector<HTMLElement>("[data-part='repeatable-rows-fields']");
    expect(fields?.style.getPropertyValue("--easy-repeatable-cols")).toBe("8rem minmax(0,1fr)");
    expect(fields?.className.split(/\s+/)).toEqual(expect.arrayContaining(["grid-cols-1", "ws-md:grid-cols-[var(--easy-repeatable-cols)]"]));
  });

  it("未给 columns 时字段在宽档等分,不写列变量", async () => {
    view = await mount(<Harness />);
    const fields = byTestId(view.host, "clauses-row-a").querySelector<HTMLElement>("[data-part='repeatable-rows-fields']");
    expect(fields?.className).toContain("ws-lg:auto-cols-fr");
    expect(fields?.style.getPropertyValue("--easy-repeatable-cols")).toBe("");
  });
});

describe("RepeatableRows 增删与上限", () => {
  it("添加走 createItem,焦点进新行第一个控件;空列表时按钮是「添加一行」", async () => {
    view = await mount(<Harness initial={[]} />);
    const add = byTestId(view.host, "clauses-add");
    expect(add.textContent).toBe("添加一行");
    await click(add);
    expect(rowKeys(view.host)).toHaveLength(1);
    const key = rowKeys(view.host)[0] ?? "";
    expect(document.activeElement).toBe(byTestId(view.host, `clauses-row-${key}-word`));
    expect(add.textContent).toBe("再加一行");
  });

  it("到 max 后添加钮禁用,删一行后恢复", async () => {
    view = await mount(<Harness max={3} motion="none" />);
    const add = byTestId(view.host, "clauses-add") as HTMLButtonElement;
    await click(add);
    expect(rowKeys(view.host)).toHaveLength(3);
    expect(add.disabled).toBe(true);
    await click(add);
    expect(rowKeys(view.host)).toHaveLength(3);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(add.disabled).toBe(false);
  });
});

describe("RepeatableRows 退场与入场动效", () => {
  it("删除的行留在原位标 exiting 且 inert,收起结束后才移除", async () => {
    view = await mount(<Harness />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toEqual(["a:exiting", "b"]);
    expect(byTestId(view.host, "clauses-row-a").hasAttribute("inert")).toBe(true);
    await settle(800);
    expect(rowKeys(view.host)).toEqual(["b"]);
  });

  it("motion=none / MotionPolicy none:删除立即移除", async () => {
    view = await mount(<Harness motion="none" />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toEqual(["b"]);
    await view.unmount();
    view = await mount(
      <MotionPolicy level="none">
        <Harness />
      </MotionPolicy>,
    );
    await click(byTestId(view.host, "clauses-remove-b"));
    expect(rowKeys(view.host)).toEqual(["a"]);
  });

  it("rowMotion={{ exit: false }}:删除立即移除,新行仍播入场", async () => {
    view = await mount(<Harness rowMotion={{ exit: false }} />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toEqual(["b"]);
    await click(byTestId(view.host, "clauses-add"));
    const added = rowKeys(view.host)[1];
    expect(byTestId(view.host, `clauses-row-${added}`).className).toContain("easy-motion-enter");
  });

  it("rowMotion={{ enter: false }}:新行不播入场,删除仍原位收起", async () => {
    view = await mount(<Harness rowMotion={{ enter: false }} />);
    await click(byTestId(view.host, "clauses-add"));
    const added = rowKeys(view.host)[2];
    expect(byTestId(view.host, `clauses-row-${added}`).className).not.toContain("easy-motion-enter");
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)[0]).toBe("a:exiting");
  });

  it("首屏已有的行不播入场,挂载后新加的行播入场", async () => {
    view = await mount(<Harness />);
    expect(byTestId(view.host, "clauses-row-a").className).not.toContain("easy-motion-enter");
    await click(byTestId(view.host, "clauses-add"));
    const added = rowKeys(view.host)[2] ?? "";
    expect(byTestId(view.host, `clauses-row-${added}`).className).toContain("easy-motion-enter");
  });
});

describe("RepeatableRows key 与焦点", () => {
  it("getKey 稳定:删掉上一行后,下一行的输入框是同一个节点、输入不串行", async () => {
    view = await mount(<Harness motion="none" />);
    const word = byTestId(view.host, "clauses-row-b-word") as HTMLInputElement;
    word.value = "已改";
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(byTestId(view.host, "clauses-row-b-word")).toBe(word);
    expect(word.value).toBe("已改");
    expect(byTestId(view.host, "clauses-remove-b").getAttribute("aria-label")).toBe("删除第 1 行");
  });

  it("删除后焦点落到同位置的下一行删除钮,删最后一行落到上一行,删光落到添加钮", async () => {
    view = await mount(<Harness motion="none" initial={[{ id: "a", word: "" }, { id: "b", word: "" }, { id: "c", word: "" }]} />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(document.activeElement).toBe(byTestId(view.host, "clauses-remove-b"));
    await click(byTestId(view.host, "clauses-remove-c"));
    expect(document.activeElement).toBe(byTestId(view.host, "clauses-remove-b"));
    await click(byTestId(view.host, "clauses-remove-b"));
    expect(document.activeElement).toBe(byTestId(view.host, "clauses-add"));
  });

  it("宿主拒绝 onChange:排队的焦点作废,之后无关的改动不抢焦点", async () => {
    view = await mount(<RejectingHarness />);
    const remove = byTestId(view.host, "clauses-remove-a");
    remove.focus();
    await click(remove);
    expect(rowKeys(view.host)).toEqual(["a", "b"]);
    await click(byTestId(view.host, "rename"));
    expect(document.activeElement).toBe(remove);
    await click(byTestId(view.host, "drop-a"));
    expect(document.activeElement).not.toBe(byTestId(view.host, "clauses-remove-b"));
  });

  it("add={false} 删光后焦点落到根节点,不掉到 body", async () => {
    view = await mount(<Harness motion="none" add={false} initial={[{ id: "a", word: "" }]} />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(document.activeElement).toBe(byTestId(view.host, "clauses"));
  });
});

describe("RepeatableRows 添加插槽与文案", () => {
  it("add={false} 隐藏添加钮;labels / locale 覆盖文案", async () => {
    view = await mount(<Harness add={false} />);
    expect(view.host.querySelector("[data-part='repeatable-rows-add']")).toBeNull();
    await view.unmount();
    view = await mount(<Harness locale="en" labels={{ addAnother: "Add clause" }} />);
    expect(byTestId(view.host, "clauses-add").textContent).toBe("Add clause");
    expect(byTestId(view.host, "clauses-remove-a").getAttribute("aria-label")).toBe("Remove row 1");
  });

  it("add 渲染函数替换默认按钮,拿到同一个 api:canAdd 跟随 max,api.add 后焦点进新行", async () => {
    view = await mount(
      <Harness
        max={3}
        motion="none"
        add={(api) => (
          <button type="button" data-test-id="custom-add" disabled={!api.canAdd} onClick={api.add}>
            自定义
          </button>
        )}
      />,
    );
    expect(view.host.querySelector("[data-part='repeatable-rows-add']")).toBeNull();
    const custom = byTestId(view.host, "custom-add") as HTMLButtonElement;
    await click(custom);
    const key = rowKeys(view.host)[2] ?? "";
    expect(document.activeElement).toBe(byTestId(view.host, `clauses-row-${key}-word`));
    expect(custom.disabled).toBe(true);
  });

  it("删光后焦点落到自定义添加控件", async () => {
    view = await mount(
      <Harness motion="none" initial={[{ id: "a", word: "" }]} add={(api) => <button type="button" data-test-id="custom-add" onClick={api.add}>自定义</button>} />,
    );
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(document.activeElement).toBe(byTestId(view.host, "custom-add"));
  });
});

describe("RepeatableRows min", () => {
  it("到 min 时不渲染删除钮(行内排版留同宽空位),多于 min 时恢复", async () => {
    view = await mount(<Harness min={2} motion="none" />);
    expect(view.host.querySelector("[data-part='repeatable-rows-remove']")).toBeNull();
    const placeholder = byTestId(view.host, "clauses-row-a").querySelector("[data-part='repeatable-rows-remove-placeholder']")!;
    expect(placeholder.getAttribute("aria-hidden")).toBe("true");
    expect(placeholder.className.split(" ")).toEqual(expect.arrayContaining(["size-8", "shrink-0"]));
    await click(byTestId(view.host, "clauses-add"));
    expect(view.host.querySelector("[data-part='repeatable-rows-remove-placeholder']")).toBeNull();
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toHaveLength(2);
    expect(view.host.querySelector("[data-part='repeatable-rows-remove']")).toBeNull();
  });

  it("删到 min 后删除钮消失:焦点落到原目标行的第一个字段,不掉到 body", async () => {
    view = await mount(<Harness min={1} motion="none" />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toEqual(["b"]);
    expect(document.activeElement).toBe(byTestId(view.host, "clauses-row-b-word"));
  });

  it("行数固定(max <= min)时不留空位;卡片排版到 min 时也不留空位", async () => {
    view = await mount(<Harness min={2} max={2} motion="none" />);
    expect(view.host.querySelector("[data-part='repeatable-rows-remove-placeholder']")).toBeNull();
    await view.unmount();
    view = await mount(<Harness min={2} layout="cards" motion="none" />);
    expect(view.host.querySelector("[data-part='repeatable-rows-remove-placeholder']")).toBeNull();
    expect(view.host.querySelector("[data-part='repeatable-rows-remove']")).toBeNull();
  });

  it("min 缺省 0:可以删到一行不剩", async () => {
    view = await mount(<Harness motion="none" initial={[{ id: "a", word: "" }]} />);
    await click(byTestId(view.host, "clauses-remove-a"));
    expect(rowKeys(view.host)).toEqual([]);
  });
});

describe("RepeatableRows 卡片排版", () => {
  it("layout=cards:每行一张卡片,标题行有行号与删除钮,卡片以行号命名;添加钮与卡片同宽", async () => {
    view = await mount(<Harness layout="cards" motion="none" />);
    expect(byTestId(view.host, "clauses").getAttribute("data-layout")).toBe("cards");
    const card = byTestId(view.host, "clauses-row-b").querySelector<HTMLElement>("[data-part='repeatable-rows-card']")!;
    expect(card.className.split(" ")).toEqual(expect.arrayContaining(["border", "border-hairline", "bg-paper"]));
    expect(card.getAttribute("role")).toBe("group");
    const title = card.querySelector("[data-part='repeatable-rows-row-title']")!;
    expect(title.textContent).toBe("第 2 行");
    expect(card.getAttribute("aria-labelledby")).toBe(title.id);
    const header = card.querySelector("[data-part='repeatable-rows-card-header']")!;
    expect(header.contains(byTestId(view.host, "clauses-remove-b"))).toBe(true);
    expect(byTestId(view.host, "clauses-add").className).toContain("w-full");
  });

  it("卡片排版添加后焦点进新行第一个字段(不是标题行里的删除钮);英文行号", async () => {
    view = await mount(<Harness layout="cards" motion="none" locale="en" />);
    await click(byTestId(view.host, "clauses-add"));
    const keys = rowKeys(view.host);
    const added = keys[keys.length - 1];
    expect(document.activeElement).toBe(byTestId(view.host, `clauses-row-${added}-word`));
    expect(byTestId(view.host, "clauses-row-a").querySelector("[data-part='repeatable-rows-row-title']")?.textContent).toBe("Row 1");
  });
});
