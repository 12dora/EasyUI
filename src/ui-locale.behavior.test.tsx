// @vitest-environment happy-dom
/**
 * User risk: 双语宿主只在根部声明一次界面语言,英文页面却冒出「当前不可用」「全选本页」等中文缺省。
 * 每个带缺省文案的组件按同一顺序取语言:组件自己的 `locale` → `UiLocaleProvider` → 组件历史缺省
 * (多数中文;UnsavedChangesProvider 仍是英文)。挂了 EasyAntdProviderZh / En 的宿主自动获得应用语言。
 */
import type { ColumnType, ColumnsType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import { act, type ReactNode } from "react";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { EasyAntdProviderEn, EasyAntdProviderZh } from "./antd";
import { DemoRoleSwitch } from "./demo/demo-role-switch";
import { DEMO_ROLE_SWITCH_LABEL_CATALOG } from "./demo/demo-role-switch-labels";
import { createDemoIdentity } from "./demo/identity";
import { installReducedMotion, mount, type MountedView } from "./enterprise/behavior-test-utils";
import { resolveUiLocale, type UiLocale } from "./label-locale";
import { PermissionProvider, useGuard } from "./permission/permission";
import { PERMISSION_LABEL_CATALOG } from "./permission/permission-labels";
import { UnsavedChangesProvider, useLeaveConfirmation, useUnsavedChanges, type LeaveConfirmation } from "./primitives/unsaved-changes";
import { UNSAVED_CHANGES_LABEL_CATALOG } from "./primitives/unsaved-changes-labels";
import { DATE_RANGE_LABELS_EN, DEFAULT_DATE_RANGE_LABELS, dateRangeColumn } from "./table/date-range-column";
import { TableCards } from "./table/table-cards";
import { DEFAULT_TABLE_CARDS_LABELS, TABLE_CARDS_LABELS_EN, TABLE_LABEL_CATALOG } from "./table/table-labels";
import { parseTableQuery, tableListParams, tableQueryOf, type TableQueryConfig } from "./table/table-query";
import { UiLocaleProvider, useUiLocale } from "./ui-locale";
import { drainHistoryGuard } from "./primitives/unsaved-changes-history-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

// 脏 Provider 卸载后守卫还有两段延迟计时,等它们在 window 还在时走完,别落到测试环境拆除之后。
afterAll(drainHistoryGuard);

afterEach(async () => {
  await clear();
  window.localStorage.clear();
});

async function clear(): Promise<void> {
  await view?.unmount();
  view = null;
}

async function show(node: ReactNode): Promise<string> {
  view = await mount(<>{node}</>);
  return document.body.textContent ?? "";
}

/** 有 `locale` 就包一层 UiLocaleProvider。 */
function inApp(locale: string | undefined, node: ReactNode): ReactNode {
  return locale ? <UiLocaleProvider locale={locale}>{node}</UiLocaleProvider> : node;
}

describe("resolveUiLocale", () => {
  it("prop > context > fallback", () => {
    expect(resolveUiLocale("en-US", "zh-CN")).toBe("en");
    expect(resolveUiLocale("zh-CN", "en")).toBe("zh-CN");
    expect(resolveUiLocale(undefined, "en")).toBe("en");
    expect(resolveUiLocale(null, undefined)).toBe("zh-CN");
    expect(resolveUiLocale("", undefined, "en")).toBe("en");
  });
});

describe("UiLocaleProvider", () => {
  function Probe() {
    return <span>{useUiLocale() ?? "none"}</span>;
  }

  it("normalises the locale and is undefined without a provider", async () => {
    expect(await show(<Probe />)).toBe("none");
    await clear();
    expect(await show(inApp("en-GB", <Probe />))).toBe("en");
  });

  it("EasyAntdProviderEn / Zh provide the app locale; uiLocale overrides", async () => {
    expect(await show(<EasyAntdProviderEn>{<Probe />}</EasyAntdProviderEn>)).toBe("en");
    await clear();
    expect(await show(<EasyAntdProviderZh>{<Probe />}</EasyAntdProviderZh>)).toBe("zh-CN");
    await clear();
    expect(await show(<EasyAntdProviderZh uiLocale="en">{<Probe />}</EasyAntdProviderZh>)).toBe("en");
  });
});

describe("PermissionProvider / useGuard", () => {
  function Reason() {
    return <span>{useGuard({ action: { allowed: false } }).reason}</span>;
  }
  const has = () => true;
  const zh = PERMISSION_LABEL_CATALOG["zh-CN"].actionDenied;
  const en = PERMISSION_LABEL_CATALOG.en.actionDenied;

  it("context en → English default (with and without a PermissionProvider)", async () => {
    expect(await show(inApp("en", <PermissionProvider has={has}><Reason /></PermissionProvider>))).toBe(en);
    await clear();
    expect(await show(inApp("en", <Reason />))).toBe(en);
  });

  it("prop beats context; neither → zh-CN", async () => {
    expect(await show(inApp("en", <PermissionProvider has={has} locale="zh-CN"><Reason /></PermissionProvider>))).toBe(zh);
    await clear();
    expect(await show(<PermissionProvider has={has}><Reason /></PermissionProvider>)).toBe(zh);
  });
});

describe("UnsavedChangesProvider", () => {
  let gate: LeaveConfirmation | null = null;
  function Dirty() {
    useUnsavedChanges(true);
    gate = useLeaveConfirmation();
    return null;
  }
  async function stayText(app: string | undefined, locale?: UiLocale): Promise<string> {
    installReducedMotion(true);
    view = await mount(inApp(app, <UnsavedChangesProvider locale={locale} testId="unsaved-changes"><Dirty /></UnsavedChangesProvider>));
    await act(async () => {
      void (gate as LeaveConfirmation).confirmLeave();
    });
    return document.body.querySelector("[data-test-id='unsaved-changes-stay']")?.textContent ?? "";
  }

  it("context zh-CN → Chinese; prop en beats it; neither → English (historic)", async () => {
    expect(await stayText("zh-CN")).toBe(UNSAVED_CHANGES_LABEL_CATALOG["zh-CN"].stay);
    await clear();
    expect(await stayText("zh-CN", "en")).toBe(UNSAVED_CHANGES_LABEL_CATALOG.en.stay);
    await clear();
    expect(await stayText(undefined)).toBe(UNSAVED_CHANGES_LABEL_CATALOG.en.stay);
  });
});

describe("TableCards", () => {
  interface Row {
    id: string;
    name: string;
  }
  const columns: ColumnsType<Row> = [{ title: "Name", dataIndex: "name", key: "name" }];
  // 不带 cards:卡片缺省文案才会按 locale / 上下文取。
  const { cards: _cards, ...CARDLESS_LABELS } = TABLE_LABEL_CATALOG.en;
  function cards(locale?: UiLocale) {
    return (
      <TableCards<Row>
        testId="list"
        rowKey="id"
        labels={CARDLESS_LABELS}
        columns={columns}
        rows={[{ id: "a", name: "Registry" }]}
        rowSelection={{ selectedRowKeys: [], onChange: () => undefined }}
        locale={locale}
      />
    );
  }

  it("context en → English; prop zh-CN beats it", async () => {
    expect(await show(inApp("en", cards()))).toContain(TABLE_CARDS_LABELS_EN.selectAll);
    await clear();
    expect(await show(inApp("en", cards("zh-CN")))).toContain(DEFAULT_TABLE_CARDS_LABELS.selectAll);
  });
});

describe("DemoRoleSwitch", () => {
  const identity = createDemoIdentity({ storageKey: "test.ui-locale", roles: [{ key: "sales", label: "业务员" }], defaultRole: "sales" });

  it("context en → English; prop beats it; neither → zh-CN", async () => {
    expect(await show(inApp("en", <DemoRoleSwitch identity={identity} />))).toContain(DEMO_ROLE_SWITCH_LABEL_CATALOG.en.label);
    await clear();
    expect(await show(inApp("en", <DemoRoleSwitch identity={identity} locale="zh-CN" />))).toContain(
      DEMO_ROLE_SWITCH_LABEL_CATALOG["zh-CN"].label,
    );
    await clear();
    expect(await show(<DemoRoleSwitch identity={identity} />)).toContain(DEMO_ROLE_SWITCH_LABEL_CATALOG["zh-CN"].label);
  });
});

describe("dateRangeColumn", () => {
  const config: TableQueryConfig = { keys: ["submittedFrom", "submittedTo"], dateKeys: ["submittedFrom", "submittedTo"] };
  const state = parseTableQuery("", config);
  const table = tableQueryOf(state, tableListParams(state), () => undefined, config);
  const column: ColumnType<{ submittedAt: string }> = { title: "Submitted", dataIndex: "submittedAt" };
  const props = { close: () => undefined } as unknown as FilterDropdownProps;
  async function resetText(app: string | undefined, locale?: UiLocale): Promise<string> {
    const decorated = dateRangeColumn(column, { fromKey: "submittedFrom", toKey: "submittedTo", table, testId: "r", locale });
    const render = decorated.filterDropdown as (props: FilterDropdownProps) => ReactNode;
    view = await mount(inApp(app, render(props)));
    return document.body.querySelector("[data-test-id='r-reset']")?.textContent ?? "";
  }

  it("dropdown follows context without a factory locale; factory locale wins; neither → zh-CN", async () => {
    expect(await resetText("en")).toBe(DATE_RANGE_LABELS_EN.reset);
    await clear();
    expect(await resetText("en", "zh-CN")).toBe(DEFAULT_DATE_RANGE_LABELS.reset);
    await clear();
    expect(await resetText(undefined)).toBe(DEFAULT_DATE_RANGE_LABELS.reset);
  });
});
