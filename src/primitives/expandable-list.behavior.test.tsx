// @vitest-environment happy-dom
/**
 * 用户风险:截断列表展开/收起按钮文案或 aria-expanded 缺失、有序列表编号重置、
 * 表格尾部退场行仍可聚焦或时长不跟随 motion 覆盖、删除单条导致已追加页重挂载。
 */
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import {
  AppendedList,
  EXPANDABLE_LIST_LABEL_CATALOG,
  ExpandableList,
  ExpandableListToggle,
  useExpandableList,
  useExpandableTableTail,
} from "./expandable-list";
import { LoadMore } from "./load-more";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const ITEMS = ["一", "二", "三", "四", "五"];

describe("ExpandableList", () => {
  it("renders first limit items always, animates tail via CollapseReveal, standard zh/en labels, continues ol numbering", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <ExpandableList
          items={ITEMS}
          limit={2}
          as="ol"
          renderItem={(item) => <li key={item} data-part="row">{item}</li>}
          testId="exp"
        />
      </MotionPolicy>,
    );
    expect(view.host.querySelectorAll("[data-part='row']")).toHaveLength(2);
    const toggle = byTestId(view.host, "exp-toggle");
    expect(toggle.textContent).toBe("查看全部 5 项");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    await click(toggle);
    expect(view.host.querySelectorAll("[data-part='row']")).toHaveLength(5);
    expect(toggle.textContent).toBe("收起");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(byTestId(view.host, "exp-tail").dataset.part).toBe("collapse-reveal");
    const tailOl = view.host.querySelector<HTMLOListElement>("[data-part='expandable-list-tail']")!;
    expect(tailOl.start).toBe(3);

    await click(toggle);
    expect(view.host.querySelectorAll("[data-part='row']")).toHaveLength(2);
  });

  it("renders no toggle when items.length <= limit and supports English locale", async () => {
    view = await mount(
      <ExpandableList items={ITEMS.slice(0, 2)} limit={2} renderItem={(item) => <div key={item}>{item}</div>} testId="short" />,
    );
    expect(view.host.querySelector("[data-test-id='short-toggle']")).toBeNull();
    await view.rerender(
      <ExpandableList items={ITEMS} limit={2} locale="en" renderItem={(item) => <div key={item}>{item}</div>} testId="short" />,
    );
    expect(byTestId(view.host, "short-toggle").textContent).toBe("Show all 5");
    expect(Object.keys(EXPANDABLE_LIST_LABEL_CATALOG.en)).toEqual(Object.keys(EXPANDABLE_LIST_LABEL_CATALOG["zh-CN"]));
  });

  it("table body helper: sets inert & aria-hidden while closing, respects custom & zero duration motion", async () => {
    function TableDemo({ motion }: { motion?: { duration: number } }) {
      const list = useExpandableList({ items: ITEMS, limit: 2, defaultOpen: true });
      const tail = useExpandableTableTail(list.open, motion);
      return (
        <div>
          <table>
            <tbody id={list.tailId}>
              {list.head.map((item) => <tr key={item} data-part="tr"><td>{item}</td></tr>)}
              {tail.present ? list.tail.map((item) => <tr key={item} data-part="tr-tail" {...tail.rowProps}><td>{item}</td></tr>) : null}
            </tbody>
          </table>
          <ExpandableListToggle open={list.open} total={list.total} hidden={list.hiddenCount} triggerProps={list.triggerProps} testId="tbl-toggle" />
        </div>
      );
    }
    view = await mount(<TableDemo motion={{ duration: 0.25 }} />);
    expect(view.host.querySelectorAll("[data-part='tr-tail']")).toHaveLength(3);
    await click(byTestId(view.host, "tbl-toggle"));
    const closingRow = view.host.querySelector<HTMLElement>("[data-part='tr-tail']")!;
    expect(closingRow.getAttribute("aria-hidden")).toBe("true");
    expect(closingRow.hasAttribute("inert")).toBe(true);
    expect(closingRow.style.transitionDuration).toBe("0.25s");

    await view.unmount();
    // duration: 0 视为立即卸载
    view = await mount(<TableDemo motion={{ duration: 0 }} />);
    await click(byTestId(view.host, "tbl-toggle"));
    expect(view.host.querySelectorAll("[data-part='tr-tail']")).toHaveLength(0);
  });
});

describe("AppendedList & LoadMore flat rows", () => {
  it("LoadMore with items + renderItem renders flat in given order, animates appended rows once, handles empty lists & reorders", async () => {
    function PagedDemo() {
      const [list, setList] = useState<string[]>([]);
      const [pagesLoaded, setPagesLoaded] = useState(0);
      return (
        <div>
          <button type="button" data-test-id="seed" onClick={() => setList(["一", "二"])}>首屏</button>
          <button type="button" data-test-id="reorder" onClick={() => setList(["三", "一", "二", "四"])}>重排</button>
          <button type="button" data-test-id="clear" onClick={() => setList([])}>清空</button>
          <LoadMore
            items={list}
            getKey={(item) => item}
            listAs="ol"
            renderItem={(item) => <li key={item} data-part="paged-row" data-key={item}>{item}</li>}
            hasMore={list.length < ITEMS.length}
            pagesLoaded={pagesLoaded}
            onLoadMore={() => {
              setList((prev) => [...prev, ...ITEMS.slice(prev.length, prev.length + 2)]);
              setPagesLoaded((p) => p + 1);
            }}
            testId="lm"
          />
        </div>
      );
    }
    // 初始空列表不死循环
    view = await mount(<PagedDemo />);
    expect(view.host.querySelectorAll("[data-part='paged-row']")).toHaveLength(0);

    // 首屏到达不播追加动画
    await click(byTestId(view.host, "seed"));
    const firstRow = view.host.querySelector<HTMLElement>("[data-key='一']")!;
    expect(firstRow.className).not.toContain("easy-motion-enter");

    // 翻页追加:扁平落在同一 <ol> 内,新行获 easy-motion-enter 与错峰延迟
    await click(byTestId(view.host, "lm-button"));
    const ol = byTestId(view.host, "lm-list");
    expect(ol.tagName).toBe("OL");
    expect(ol.querySelectorAll(":scope > li")).toHaveLength(4);
    const rowThree = view.host.querySelector<HTMLElement>("[data-key='三']")!;
    const rowFour = view.host.querySelector<HTMLElement>("[data-key='四']")!;
    expect(rowThree.className).toContain("easy-motion-enter");
    expect(rowFour.className).toContain("easy-motion-enter");
    expect(rowThree.style.getPropertyValue("--easy-motion-delay")).toBe("0ms");
    expect(rowFour.style.getPropertyValue("--easy-motion-delay")).not.toBe("0ms");

    // 重排严格遵守传入顺序且不重挂载
    await click(byTestId(view.host, "reorder"));
    expect([...ol.querySelectorAll<HTMLElement>(":scope > li")].map((el) => el.dataset.key)).toEqual(["三", "一", "二", "四"]);
    expect(view.host.querySelector<HTMLElement>("[data-key='三']")).toBe(rowThree);

    // 清空到空列表不死循环
    await click(byTestId(view.host, "clear"));
    expect(view.host.querySelectorAll("[data-part='paged-row']")).toHaveLength(0);
  });

  it("AppendedList respects MotionPolicy level=none on appended rows", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <AppendedList items={["a", "b"]} getKey={(x) => x} renderItem={(x) => <div data-key={x}>{x}</div>} testId="al" />
      </MotionPolicy>,
    );
    await view.rerender(
      <MotionPolicy level="none">
        <AppendedList items={["a", "b", "c"]} getKey={(x) => x} renderItem={(x) => <div data-key={x}>{x}</div>} testId="al" />
      </MotionPolicy>,
    );
    expect(view.host.querySelector<HTMLElement>("[data-key='c']")!.className).not.toContain("easy-motion-enter");
  });
});
