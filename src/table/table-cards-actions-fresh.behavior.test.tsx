// @vitest-environment happy-dom
/**
 * 用户风险:宿主用 `actionsColumn(...)` 写操作列(不走 `actions` 属性),列只建一次、按钮经 ref 读提交中 / 权限。
 * 卡片是 `memo` 的:列身份不变时动作按钮停在旧的可用态。`ClientTable` / `DataTable` 的 `cellsVersion` 是宿主的开关:
 * 交进来的状态一变卡片重画。反过来,长列表里与卡片无关的父组件重渲染不许把每张卡的动作格 / 定义表都重算一遍。
 */
import { useMemo, useRef, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { actionsColumn } from "./column-presets";
import { TableCards } from "./table-cards";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  region: string;
}

function rowsOf(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `名称 ${index}`, region: `区域 ${index}` }));
}

let view: MountedView | null = null;
const calls = { action: 0, field: 0 };

afterEach(async () => {
  await view?.unmount();
  view = null;
  calls.action = 0;
  calls.field = 0;
  document.body.innerHTML = "";
});

function actionItems(row: Row, disabled: boolean) {
  return [{ key: "handle", label: "处理", testId: `act-${row.id}`, disabled }];
}

/** 行也只建一次:每次渲染给新的行对象,卡片会因行变了而重画,测不到 `cellsVersion`。 */
const TWO = rowsOf(2);

/** 列只建一次,操作列经 ref 读提交中状态(列身份与 render 身份始终不变)。 */
function RefHost({ withVersion }: { withVersion: boolean }) {
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const columns = useMemo<MobileColumn<Row>[]>(
    () => [
      { title: "名称", dataIndex: "name", key: "name" },
      actionsColumn<Row>({ title: "操作" }, { items: (row) => actionItems(row, pendingRef.current) }),
    ],
    [],
  );
  return (
    <CompactLayoutProvider compact>
      <button type="button" data-test-id="toggle" onClick={() => setPending((value) => !value)} />
      <ClientTable<Row> testId="t" rowKey="id" columns={columns} rows={TWO} cellsVersion={withVersion ? pending : undefined} />
    </CompactLayoutProvider>
  );
}

function disabledOf(id: string): boolean {
  return byTestId(view!.host, `act-${id}`).hasAttribute("disabled");
}

describe("ClientTable cellsVersion:操作列读 ref 时卡片按钮的刷新开关", () => {
  it("给了 cellsVersion:状态一变卡片按钮刷新", async () => {
    view = await mount(<RefHost withVersion />);
    expect(disabledOf("r0")).toBe(false);
    await click(byTestId(view.host, "toggle"));
    expect(disabledOf("r0")).toBe(true);
    expect(disabledOf("r1")).toBe(true);
    await click(byTestId(view.host, "toggle"));
    expect(disabledOf("r1")).toBe(false);
  });

  it("没给 cellsVersion:列与 items 身份都不变,卡片按 memo 跳过(这正是要交 cellsVersion 的场景)", async () => {
    view = await mount(<RefHost withVersion={false} />);
    await click(byTestId(view.host, "toggle"));
    expect(disabledOf("r0")).toBe(false);
  });
});

const COUNTED: MobileColumn<Row>[] = [
  { title: "名称", dataIndex: "name", key: "name" },
  {
    title: "区域",
    dataIndex: "region",
    key: "region",
    render: (value: string) => {
      calls.field += 1;
      return value;
    },
  },
  actionsColumn<Row>(
    { title: "操作" },
    {
      items: () => {
        calls.action += 1;
        return [];
      },
    },
  ),
];

const MANY = rowsOf(1000);

function LargeHost() {
  const [tick, setTick] = useState(0);
  const [version, setVersion] = useState(0);
  return (
    <>
      <button type="button" data-test-id="unrelated" onClick={() => setTick((value) => value + 1)}>
        {tick}
      </button>
      <button type="button" data-test-id="bump" onClick={() => setVersion((value) => value + 1)} />
      <TableCards<Row> testId="big" rowKey="id" columns={COUNTED} rows={MANY} onFilters={() => undefined} cellsVersion={version} />
    </>
  );
}

describe("长列表:无关的父组件重渲染不重算卡片", () => {
  it("1000 张卡(窗口渲染):无关更新时动作格与定义表一次都不重算;cellsVersion 变了才每张已挂卡片重算一次", async () => {
    view = await mount(<LargeHost />);
    const base = { ...calls };
    const mounted = view.host.querySelectorAll("[data-test-id='big-cards-card']").length;
    expect(mounted).toBeGreaterThan(0);
    expect(mounted).toBeLessThan(1000);
    expect(base.action).toBeGreaterThanOrEqual(mounted);
    await click(byTestId(view.host, "unrelated"));
    expect(calls).toEqual(base);
    await click(byTestId(view.host, "bump"));
    expect(calls.action).toBe(base.action + mounted);
    expect(calls.field).toBe(base.field + mounted);
  });
});
