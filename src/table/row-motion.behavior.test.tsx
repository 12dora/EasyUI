// @vitest-environment happy-dom
/**
 * 用户风险:表格 / 手机卡片删掉一行时行直接消失、下面的行瞬间上跳;宿主只能自己写 keyframes + FLIP
 * (或拉 motion/react)。useRowMotion 的退场要保证:被删的行留在原位播退场、不可点、播完才移除;
 * 受控口径播完回调;动效关掉时立即移除;翻页 / 换筛选(整页替换)不让旧页每行都播退场;
 * 退场行的树形子行一起退场;宿主的 onRow 属性不被吃掉。
 */
import type { Key } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { mergeRowMotionProps, ROW_EXIT_CLASS, rowKeyGetter, useRowMotion } from "./row-motion";
import { animationEnd, keysIn, keysWithClass, MotionProbe as Probe, rowsIn, type MotionRow as Row } from "./row-motion-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A: Row = { id: "a", name: "甲" };
const B: Row = { id: "b", name: "乙" };
const C: Row = { id: "c", name: "丙" };
const D: Row = { id: "d", name: "丁" };
const exitSpec = MOTION_PRESETS.default.exit;
const exitMs = Math.round(exitSpec.duration * 1000);

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

describe("useRowMotion 自动退场(缺省口径)", () => {
  it("被删的行留在原位播退场(类、inert、CSS 变量),动画结束才移除;宿主类名保留", async () => {
    view = await mount(<Probe rows={[A, B, C]} options={{}} />);
    await view.rerender(<Probe rows={[A, C]} options={{}} />);
    expect(keysIn(view.host)).toEqual(["a", "b", "c"]);
    const leaving = rowsIn(view.host)[1]!;
    expect(leaving.className.split(" ")).toEqual([ROW_EXIT_CLASS, "host-b"]);
    expect(leaving.hasAttribute("inert")).toBe(true);
    expect(leaving.getAttribute("aria-hidden")).toBe("true");
    expect(leaving.style.getPropertyValue("--easy-motion-duration")).toBe(`${exitMs}ms`);
    expect(rowsIn(view.host)[0]!.className).toBe("host-a");

    await animationEnd(leaving, "some-child-animation");
    expect(keysIn(view.host)).toEqual(["a", "b", "c"]);
    await animationEnd(leaving, "eui-row-exit");
    expect(keysIn(view.host)).toEqual(["a", "c"]);
  });

  it("animationend 丢失时兜底计时移除", async () => {
    view = await mount(<Probe rows={[A, B]} options={{}} />);
    await view.rerender(<Probe rows={[A]} options={{}} />);
    expect(keysIn(view.host)).toEqual(["a", "b"]);
    await settle(exitMs + 80);
    expect(keysIn(view.host)).toEqual(["a"]);
  });

  it("整页替换(新列表与上一列表无共同行)不留旧行", async () => {
    view = await mount(<Probe rows={[A, B]} options={{}} />);
    await view.rerender(<Probe rows={[C, D]} options={{}} />);
    expect(keysIn(view.host)).toEqual(["c", "d"]);
    expect(keysWithClass(view.host, ROW_EXIT_CLASS)).toEqual([]);
  });

  it("经过空列表翻页([a,b,c] → [] → [d]):清空时不播退场,新页里不混入旧行;新页行不入场", async () => {
    view = await mount(<Probe rows={[A, B, C]} options={{}} />);
    await view.rerender(<Probe rows={[]} options={{}} />);
    expect(keysIn(view.host)).toEqual([]);
    await view.rerender(<Probe rows={[D]} options={{}} />);
    expect(keysIn(view.host)).toEqual(["d"]);
    expect(keysWithClass(view.host, ROW_EXIT_CLASS)).toEqual([]);
    expect(keysWithClass(view.host, "eui-row-enter")).toEqual([]);
  });

  it("同一页经过空列表重载([a,b] → [] → [a,b]):不算新增,不入场", async () => {
    view = await mount(<Probe rows={[A, B]} options={{}} />);
    await view.rerender(<Probe rows={[]} options={{}} />);
    await view.rerender(<Probe rows={[A, B]} options={{}} />);
    expect(keysIn(view.host)).toEqual(["a", "b"]);
    expect(keysWithClass(view.host, "eui-row-enter")).toEqual([]);
  });

  it("只剩一行被删空仍播退场;退场途中来了新页,旧行立即清掉", async () => {
    view = await mount(<Probe rows={[A]} options={{}} />);
    await view.rerender(<Probe rows={[]} options={{}} />);
    expect(keysWithClass(view.host, ROW_EXIT_CLASS)).toEqual(["a"]);
    await view.rerender(<Probe rows={[C, D]} options={{}} />);
    expect(keysIn(view.host)).toEqual(["c", "d"]);
  });

  it("exit: false 立即移除;MotionPolicy none / motion=\"none\" 下也立即移除", async () => {
    view = await mount(<Probe rows={[A, B]} options={{ exit: false }} />);
    await view.rerender(<Probe rows={[A]} options={{ exit: false }} />);
    expect(keysIn(view.host)).toEqual(["a"]);
    await view.unmount();

    view = await mount(
      <MotionPolicy level="none">
        <Probe rows={[A, B]} options={{}} />
      </MotionPolicy>,
    );
    await view.rerender(
      <MotionPolicy level="none">
        <Probe rows={[A]} options={{}} />
      </MotionPolicy>,
    );
    expect(keysIn(view.host)).toEqual(["a"]);
    await view.unmount();

    view = await mount(<Probe rows={[A, B]} options={{ motion: "none" }} />);
    await view.rerender(<Probe rows={[A]} options={{ motion: "none" }} />);
    expect(keysIn(view.host)).toEqual(["a"]);
  });
});

describe("useRowMotion 受控退场", () => {
  it("exit.rowKeys 里的行播退场,结束后回调 onExited 一次", async () => {
    const exited = vi.fn<(key: Key) => void>();
    view = await mount(<Probe rows={[A, B]} options={{ exit: { rowKeys: ["b"], onExited: exited } }} />);
    const leaving = rowsIn(view.host)[1]!;
    expect(leaving.classList.contains(ROW_EXIT_CLASS)).toBe(true);
    await animationEnd(leaving, "eui-row-exit");
    await animationEnd(leaving, "eui-row-exit");
    await settle(exitMs + 80);
    expect(exited.mock.calls).toEqual([["b"]]);
  });

  it("无动效时下一拍回调", async () => {
    installReducedMotion(true);
    const exited = vi.fn<(key: Key) => void>();
    view = await mount(<Probe rows={[A, B]} options={{ exit: { rowKeys: ["b"], onExited: exited } }} />);
    await settle(5);
    expect(exited.mock.calls).toEqual([["b"]]);
  });
});

describe("退场行带走子行", () => {
  it("树形子行跟父行一起打退场类(inert),不单独回调", async () => {
    const parent: Row = { id: "p", children: [{ id: "p1", children: [{ id: "p1a" }] }] };
    // 模拟 antd 树形表:子行是同级 tr,同一个 onRow 给每一行(含子行)取属性。
    function Tree() {
      const motion = useRowMotion([parent, A], (row: Row) => row.id, { exit: { rowKeys: ["p"], onExited: () => undefined } });
      const all = [parent, parent.children![0]!, parent.children![0]!.children![0]!, A];
      return (
        <table>
          <tbody>
            {all.map((row) => (
              <tr key={row.id} data-row-key={row.id} {...motion.rowProps(row)} />
            ))}
          </tbody>
        </table>
      );
    }
    view = await mount(<Tree />);
    expect(keysWithClass(view.host, ROW_EXIT_CLASS, "tr")).toEqual(["p", "p1", "p1a"]);
    expect(view.host.querySelector("tr[data-row-key='p1a']")!.hasAttribute("inert")).toBe(true);
  });
});

describe("row-motion helpers", () => {
  it("rowKeyGetter 接受字段名或函数", () => {
    expect(rowKeyGetter<Row>("id")(A)).toBe("a");
    expect(rowKeyGetter<Row>((row) => `k-${row.id}`)(A)).toBe("k-a");
  });

  it("mergeRowMotionProps:无行动画时原样返回宿主属性", () => {
    const host = { className: "x" };
    expect(mergeRowMotionProps(host, {})).toBe(host);
    expect(mergeRowMotionProps(undefined, { className: ROW_EXIT_CLASS })).toEqual({ className: ROW_EXIT_CLASS });
  });
});
