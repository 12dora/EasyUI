// @vitest-environment happy-dom
/**
 * 用户风险:从详情页逐条浏览后回到列表,用户找不到刚看过的是哪一行(长列表、分页、树形展开里尤其明显),
 * 宿主只好各自手写 scrollIntoView + 计时闪烁。`highlightRowKey` / `locateTableRow` 要保证:
 * 行滚到视野中间并带 `data-row-locate`,到点自动摘掉;行晚到(异步加载、翻到对应页)时补上一次;
 * 同一个 key 不重复滚动;系统减少动态时不平滑滚动;行不在 DOM 里什么都不做;树形子行与手机卡片同样适用。
 */
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DensityTable } from "./density-table";
import { findTableRow, locateTableRow, ROW_LOCATE_ATTR, ROW_LOCATE_MS, useRowLocate } from "./row-locate";
import { TableCards } from "./table-cards";
import { ClientTable } from "./client-table";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockReset();
  installReducedMotion(false);
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
});

let view: MountedView | null = null;
afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

function located(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll(`[${ROW_LOCATE_ATTR}]`)).map((node) => node.getAttribute("data-row-key") ?? "");
}

function Probe({ rows, target }: { rows: string[]; target: string | undefined }) {
  const ref = useRef<HTMLUListElement>(null);
  useRowLocate(ref, target, rows);
  return (
    <ul ref={ref}>
      {rows.map((id) => (
        <li key={id} data-row-key={id}>
          {id}
        </li>
      ))}
    </ul>
  );
}

describe("locateTableRow", () => {
  it("scrolls the matching row to the middle, marks it, and drops the mark after the hold time", async () => {
    vi.useFakeTimers();
    view = await mount(<Probe rows={["a", "b"]} target={undefined} />);
    const clear = locateTableRow(view.host, "b");
    expect(clear).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", inline: "nearest", behavior: "smooth" });
    expect(located(view.host)).toEqual(["b"]);
    vi.advanceTimersByTime(ROW_LOCATE_MS + 10);
    expect(located(view.host)).toEqual([]);
  });

  it("jumps instead of smooth-scrolling under reduced motion", async () => {
    installReducedMotion(true);
    view = await mount(<Probe rows={["a"]} target={undefined} />);
    locateTableRow(view.host, "a");
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: "auto" }));
  });

  it("does nothing and returns null when the row is not in the DOM", async () => {
    view = await mount(<Probe rows={["a"]} target={undefined} />);
    expect(locateTableRow(view.host, "zzz")).toBeNull();
    expect(locateTableRow(null, "a")).toBeNull();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(findTableRow(view.host, "a")?.textContent).toBe("a");
  });

  it("matches numeric keys by their string form and the returned function removes the mark early", async () => {
    view = await mount(<Probe rows={["7"]} target={undefined} />);
    const clear = locateTableRow(view.host, 7);
    expect(located(view.host)).toEqual(["7"]);
    clear?.();
    expect(located(view.host)).toEqual([]);
  });
});

describe("useRowLocate", () => {
  it("locates once when the key is given, not again on re-renders with the same key", async () => {
    view = await mount(<Probe rows={["a", "b"]} target="b" />);
    expect(located(view.host)).toEqual(["b"]);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    await view.rerender(<Probe rows={["a", "b", "c"]} target="b" />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("waits for the row to arrive (async load / page switch), then locates it", async () => {
    view = await mount(<Probe rows={["a"]} target="late" />);
    expect(located(view.host)).toEqual([]);
    expect(scrollIntoView).not.toHaveBeenCalled();
    await view.rerender(<Probe rows={["a", "late"]} target="late" />);
    expect(located(view.host)).toEqual(["late"]);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("moves the mark when the key changes and clears it (re-arming) when the key is removed", async () => {
    view = await mount(<Probe rows={["a", "b"]} target="a" />);
    await view.rerender(<Probe rows={["a", "b"]} target="b" />);
    expect(located(view.host)).toEqual(["b"]);
    await view.rerender(<Probe rows={["a", "b"]} target={undefined} />);
    expect(located(view.host)).toEqual([]);
    await view.rerender(<Probe rows={["a", "b"]} target="b" />);
    expect(located(view.host)).toEqual(["b"]);
    expect(scrollIntoView).toHaveBeenCalledTimes(3);
  });

  it("drops the mark when unmounted", async () => {
    view = await mount(<Probe rows={["a"]} target="a" />);
    const row = findTableRow(view.host, "a")!;
    await view.unmount();
    expect(row.hasAttribute(ROW_LOCATE_ATTR)).toBe(false);
  });
});

describe("tables", () => {
  const COLUMNS = [{ title: "名称", dataIndex: "name", key: "name" }];
  const TREE: Row[] = [
    { id: "p", name: "父", children: [{ id: "c", name: "子" }] },
    { id: "q", name: "乙" },
  ];

  it("DensityTable highlights a plain row without touching rowClassName", async () => {
    view = await mount(
      <DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={TREE} pagination={false} rowClassName={() => "host-row"} highlightRowKey="q" />,
    );
    expect(located(view.host)).toEqual(["q"]);
    const row = view.host.querySelector<HTMLElement>('tr[data-row-key="q"]')!;
    expect(row.classList.contains("host-row")).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("DensityTable finds a tree child once its parent is expanded", async () => {
    view = await mount(
      <DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={TREE} pagination={false} expandable={{ defaultExpandAllRows: true }} highlightRowKey="c" />,
    );
    expect(located(view.host)).toEqual(["c"]);
  });

  it("DensityTable leaves a collapsed child alone", async () => {
    view = await mount(<DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={TREE} pagination={false} highlightRowKey="c" />);
    expect(located(view.host)).toEqual([]);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("ClientTable highlights the row on the current page", async () => {
    view = await mount(<ClientTable<Row> testId="ct" rowKey="id" columns={COLUMNS} rows={TREE} pagination={false} mobile="table" highlightRowKey="q" />);
    expect(located(view.host)).toEqual(["q"]);
  });

  it("TableCards highlights the card", async () => {
    view = await mount(<TableCards<Row> testId="cards" rowKey="id" columns={COLUMNS} rows={TREE} highlightRowKey="q" />);
    expect(located(view.host)).toEqual(["q"]);
    expect(view.host.querySelector("li[data-row-locate]")).not.toBeNull();
  });
});
