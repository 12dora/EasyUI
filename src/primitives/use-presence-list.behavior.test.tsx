// @vitest-environment happy-dom
/**
 * 用户风险:删掉一条记录时整行瞬间消失、其余行跳位;或退场途中又加回来却被删掉;或打印 / 减少动效时
 * 删掉的行迟迟不走。这里钉住 usePresenceList 的生命周期:保留 → onExited 移除、取消退场、无动效立即移除。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { staggerEnterProps, usePresenceList } from "./use-presence-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const rowKey = (row: Row) => row.id;

function Harness({ rows }: { rows: Row[] }) {
  const entries = usePresenceList(rows, rowKey);
  return (
    <ul>
      {entries.map((entry) => (
        <li key={entry.key} data-key={entry.key} data-exiting={String(entry.exiting)}>
          {entry.item.name}
          <button type="button" data-done={entry.key} onClick={entry.onExited}>
            done
          </button>
        </li>
      ))}
    </ul>
  );
}

/** 宿主常见写法:每次渲染重建过滤后的数组(新引用、key 不变)。 */
function FilteringHarness({ rows }: { rows: Row[] }) {
  const visible = rows.filter((row) => row.name.length > 0).map((row) => ({ ...row }));
  const entries = usePresenceList(visible, rowKey);
  return (
    <ul>
      {entries.map((entry) => (
        <li key={entry.key} data-key={entry.key} data-exiting={String(entry.exiting)}>
          {entry.item.name}
        </li>
      ))}
    </ul>
  );
}

const A = { id: "a", name: "合同 A" };
const B = { id: "b", name: "合同 B" };
const C = { id: "c", name: "合同 C" };

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

function shown(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll<HTMLElement>("li")).map((li) => `${li.dataset.key}:${li.dataset.exiting}`);
}

async function done(host: ParentNode, key: string): Promise<void> {
  const button = host.querySelector(`[data-done='${key}']`);
  if (!button) throw new Error(`Missing done button ${key}`);
  await click(button);
}

describe("usePresenceList", () => {
  it("首次渲染:全部项 exiting=false,顺序同输入", async () => {
    view = await mount(<Harness rows={[A, B, C]} />);
    expect(shown(view.host)).toEqual(["a:false", "b:false", "c:false"]);
  });

  it("删除的项留在原位置标 exiting,调 onExited 后才移除", async () => {
    view = await mount(<Harness rows={[A, B, C]} />);
    await view.rerender(<Harness rows={[A, C]} />);
    expect(shown(view.host)).toEqual(["a:false", "b:true", "c:false"]);
    await done(view.host, "b");
    expect(shown(view.host)).toEqual(["a:false", "c:false"]);
  });

  it("退场途中同 key 又回来:取消退场,按新列表位置显示", async () => {
    view = await mount(<Harness rows={[A, B, C]} />);
    await view.rerender(<Harness rows={[A, C]} />);
    await view.rerender(<Harness rows={[B, A, C]} />);
    expect(shown(view.host)).toEqual(["b:false", "a:false", "c:false"]);
    // 已取消的项再调 onExited 不应移除它。
    await done(view.host, "b");
    expect(shown(view.host)).toEqual(["b:false", "a:false", "c:false"]);
  });

  it("连续删除:先退场的项保持在上一次的位置,新项按新顺序", async () => {
    view = await mount(<Harness rows={[A, B, C]} />);
    await view.rerender(<Harness rows={[B, C]} />);
    await view.rerender(<Harness rows={[C]} />);
    expect(shown(view.host)).toEqual(["a:true", "b:true", "c:false"]);
    await done(view.host, "a");
    expect(shown(view.host)).toEqual(["b:true", "c:false"]);
  });

  it("全部删空:退场项仍显示,逐个结束后为空", async () => {
    view = await mount(<Harness rows={[A, B]} />);
    await view.rerender(<Harness rows={[]} />);
    expect(shown(view.host)).toEqual(["a:true", "b:true"]);
    await done(view.host, "a");
    await done(view.host, "b");
    expect(shown(view.host)).toEqual([]);
  });

  it("每次渲染重建数组(key 不变)不触发死循环;删除仍进入退场,退场项显示删除前的最新数据", async () => {
    view = await mount(<FilteringHarness rows={[A, B]} />);
    await view.rerender(<FilteringHarness rows={[A, { id: "b", name: "合同 B(已改)" }]} />);
    await view.rerender(<FilteringHarness rows={[A, { id: "b", name: "合同 B(已改)" }]} />);
    expect(shown(view.host)).toEqual(["a:false", "b:false"]);
    await view.rerender(<FilteringHarness rows={[A]} />);
    expect(shown(view.host)).toEqual(["a:false", "b:true"]);
    expect(view.host.querySelector("[data-key='b']")?.textContent).toBe("合同 B(已改)");
  });

  it("MotionPolicy level=none:删除的项立即消失,exiting 永不为 true", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Harness rows={[A, B, C]} />
      </MotionPolicy>,
    );
    await view.rerender(
      <MotionPolicy level="none">
        <Harness rows={[A, C]} />
      </MotionPolicy>,
    );
    expect(shown(view.host)).toEqual(["a:false", "c:false"]);
  });

  it("退场途中关掉动效:退场项被清掉;重新开启后不会复活", async () => {
    const tree = (rows: Row[], level: "default" | "none") => (
      <MotionPolicy level={level}>
        <Harness rows={rows} />
      </MotionPolicy>
    );
    view = await mount(tree([A, B], "default"));
    await view.rerender(tree([A], "default"));
    expect(shown(view.host)).toEqual(["a:false", "b:true"]);
    await view.rerender(tree([A], "none"));
    expect(shown(view.host)).toEqual(["a:false"]);
    await view.rerender(tree([A], "default"));
    expect(shown(view.host)).toEqual(["a:false"]);
  });

  it("系统减少动效:删除的项立即消失", async () => {
    installReducedMotion(true);
    view = await mount(<Harness rows={[A, B]} />);
    await view.rerender(<Harness rows={[B]} />);
    expect(shown(view.host)).toEqual(["b:false"]);
  });
});

function delayOf(props: ReturnType<typeof staggerEnterProps>): string | undefined {
  return (props?.style as Record<string, string> | undefined)?.["--easy-motion-delay"];
}

describe("staggerEnterProps", () => {
  const spec = MOTION_PRESETS.default.enter;

  it("父容器首次挂载:按序号错峰,超过 staggerMax 共用最后一档", () => {
    const delay = (index: number) => delayOf(staggerEnterProps({ spec, parentEntry: true, index }));
    expect(delay(0)).toBe("0ms");
    expect(delay(2)).toBe(`${2 * spec.stagger}ms`);
    expect(delay(99)).toBe(`${spec.staggerMax * spec.stagger}ms`);
  });

  it("父容器已挂载后新增的项:单独入场,无延迟", () => {
    const props = staggerEnterProps({ spec, parentEntry: false, index: 5 });
    expect(props?.className).toBe("easy-motion-enter");
    expect(delayOf(props)).toBe("0ms");
  });

  it("无动效规格:不加类", () => {
    expect(staggerEnterProps({ spec: null, parentEntry: true, index: 0 })).toBeNull();
  });
});
