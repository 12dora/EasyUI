// @vitest-environment happy-dom
/**
 * 用户风险:列设置按钮单独占一行工具条,筛选行下面又多一行;挪进筛选行后按钮和表格各管一份列状态,
 * 勾掉的列表格里还在、刷新后丢失,手机卡片里又冒出来。钉住:按钮在筛选行 trailing 里、表格不再画工具条,
 * 勾选即改表头并存本地,卡片形态读同一份状态。
 */
import { act, useState } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { FilterBar } from "../primitives/filter-bar";
import { COLUMNS, headers, installColumnSettingsHooks, openSettings, render, table, type Row } from "./column-settings-test-utils";
import { columnStateStorageKey } from "./column-state";
import { useColumnSettings } from "./use-column-settings";

installColumnSettingsHooks();

function Page({ storageKey }: { storageKey?: string }) {
  const columnSettings = useColumnSettings<Row>({ columns: COLUMNS, columnStorageKey: storageKey, locale: "zh-CN", testId: "t" });
  return (
    <>
      <FilterBar testId="fb" trailing={<><span data-test-id="line">业务线</span>{columnSettings.trigger}</>}>
        <span>范围</span>
      </FilterBar>
      {table({ columnSettings })}
    </>
  );
}

describe("useColumnSettings(列设置放进筛选行)", () => {
  it("按钮在筛选行 trailing 最后、表格不画自己的工具条;勾掉一列表头即变并存进 columnStorageKey", async () => {
    const host = await render(<Page storageKey="u3:list" />);
    const trailing = host.querySelector<HTMLElement>("[data-part='filter-trailing']")!;
    expect(trailing.lastElementChild?.contains(byTestId(host, "t-column-settings"))).toBe(true);
    expect(host.querySelector("[data-test-id='t-toolbar']")).toBeNull();
    expect(host.querySelectorAll("[data-test-id='t-column-settings']")).toHaveLength(1);
    const panel = await openSettings(host);
    await click(byTestId(panel, "t-column-settings-item-owner"));
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
    expect(JSON.parse(localStorage.getItem(columnStateStorageKey("u3:list")) ?? "null")?.hidden).toEqual(["owner"]);
  });

  it("手机卡片读同一份状态:隐藏的列卡片里也不出现,按钮仍在筛选行", async () => {
    localStorage.setItem(columnStateStorageKey("u4:list"), JSON.stringify({ order: [], hidden: ["owner"], widths: {} }));
    const host = await render(<Page storageKey="u4:list" />, true);
    expect(host.textContent).toContain("Registry");
    expect(host.textContent).not.toContain("王小明");
    expect(byTestId(host, "fb").contains(byTestId(host, "t-column-settings"))).toBe(true);
  });

  it("入参不变的重渲染:trigger 元素身份稳定;列变了才换", async () => {
    const seen: unknown[] = [];
    let bump: () => void = () => undefined;
    function Probe() {
      const [tick, setTick] = useState(0);
      bump = () => setTick((n) => n + 1);
      const { trigger } = useColumnSettings<Row>({ columns: tick < 2 ? COLUMNS : COLUMNS.slice(1), columnStorageKey: "u5:list", locale: "zh-CN", testId: "t" });
      seen.push(trigger);
      return <>{trigger}</>;
    }
    await render(<Probe />);
    const before = seen.length;
    await act(async () => bump());
    expect(seen.length).toBeGreaterThan(before);
    expect(seen[seen.length - 1]).toBe(seen[0]);
    await act(async () => bump());
    expect(seen[seen.length - 1]).not.toBe(seen[0]);
  });
});
