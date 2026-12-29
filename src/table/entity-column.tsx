"use client";

/**
 * 表头实体筛选 —— 与 `searchColumn` / `filterColumn` / `dateRangeColumn` 并列的列装饰器:
 * 漏斗里放远程 `EntityPicker`(客户 / 人员 / 产品……),选中即生效,单值,写进列的查询参数(如 `customer_id`)。
 *
 * 契约与 `searchColumn` 相同:列 `key` = 查询参数,`filteredValue` 是 URL 里的当前 id,
 * 选中走 antd 的 `setSelectedKeys([id])` + `confirm()` → `DataTable` 的 `onChange` → 查询状态。
 * URL 只存 id:刷新后已选对象的名字由 `resolveLabels` 按 id 取回(EntityPicker 的已选值名字机制,
 * 在途画占位、查无记录显示「已删除或无权限」,绝不露出原始 id)。
 *
 * 手机卡片模式没有表头:列上的 `entityFilter` 标记让卡片工具条把同一个选择器放进「筛选」折叠区
 * (见 `entity-column-cards.tsx`),改动同样走表头那份筛选契约。
 */

import type { FilterDropdownProps } from "antd/es/table/interface";
import { useEffect, useRef } from "react";

import { EntityPicker, type EntityPickerItem, type EntityPickerSingleProps } from "../antd/entity-picker";
import type { ResolveLabels } from "../antd/entity-picker-value-label";
import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { FieldControlProvider } from "../primitives/field-context";
import { memoHeader, shallowDeps, signatureOf } from "./header-memo";
import type { EntityColumnLabels } from "./entity-column-labels";
import { useEntityColumnLabels, type EntityFilter } from "./entity-column-filter";
import { withFittedHeaderWidth } from "./node-text";
import type { MobileColumn } from "./table-columns";
import { HeaderTriggerIcon } from "./table-measure";
import type { TableQueryState } from "./table-query";

export { useEntityColumnLabels, type EntityFilter, type EntityPickerBinding } from "./entity-column-filter";

type PickerPassthrough<E extends EntityPickerItem> = Pick<
  EntityPickerSingleProps<E>,
  "load" | "getLabel" | "getSubject" | "renderOption" | "groupOf" | "selectedItems" | "recent" | "debounceMs"
>;

export interface EntityColumnOptions<E extends EntityPickerItem> extends PickerPassthrough<E> {
  /** 查询参数名(如 `customer_id`),也是 antd `onChange` 里这一列的 key。在表格的 `keys` 里声明。 */
  param: string;
  query: TableQueryState;
  /**
   * 按 id 取回名字(必填):URL 只存 id,刷新 / 分享链接后下拉里要显示已选对象的名字。
   * 只在名字不在已知记录(搜过的、最近使用、`selectedItems`)里时调用,每个 id 只问一次。
   */
  resolveLabels: ResolveLabels<E>;
  /** 缺省取 `ENTITY_COLUMN_LABEL_CATALOG`(搜索 / 重置 / 筛选),逐键覆盖;业务对象明确时覆盖 `placeholder`。 */
  labels?: Partial<EntityColumnLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 下拉 test id,缺省 `<param>-entity`;选择器 `-picker`,重置 `-reset`,图标 `-icon`。 */
  testId?: string;
}

/**
 * 表头实体筛选:漏斗里一个远程选择器 + 重置;选中即生效(不用再点确定),清除或重置即撤掉条件。
 * 图标在查询参数有值时高亮;每次改动回到第 1 页(普通筛选 patch)。
 *
 * 列请放在 `useMemo` 里构造;宿主每次渲染都重建时,参数(含选择器回调的引用)与当前 id 不变就复用同一份表头部件。
 */
export function entityColumn<T, E extends EntityPickerItem>(column: MobileColumn<T>, options: EntityColumnOptions<E>): MobileColumn<T> {
  return withFittedHeaderWidth({ ...column, ...entityHeaderParts<T, E>(options) });
}

function entityHeaderParts<T, E extends EntityPickerItem>(options: EntityColumnOptions<E>): Partial<MobileColumn<T>> {
  const { param, query, labels, locale, testId: ownTestId, ...picker } = options;
  const testId = ownTestId ?? `${param}-entity`;
  const value = query.filters[param]?.[0] ?? "";
  return memoHeader(`entity:${param}:${testId}`, signatureOf(value, labels, locale), shallowDeps(picker), () => {
    const filter: EntityFilter = {
      labels,
      locale,
      renderPicker: (binding) => (
        <EntityPicker<E>
          {...picker}
          value={binding.value}
          onChange={(next: string | null) => binding.onChange(next)}
          labels={{ placeholder: binding.placeholder }}
          locale={locale}
          testId={binding.testId}
        />
      ),
    };
    return {
      key: param,
      entityFilter: filter,
      filteredValue: value ? [value] : null,
      filterDropdown: (props: FilterDropdownProps) => <EntityFilterDropdown {...props} filter={filter} testId={testId} />,
      filterIcon: (filtered: boolean) => <EntityFilterIcon filter={filter} testId={testId} active={filtered} />,
    };
  });
}

/** 表头图标:与漏斗 / 放大镜同一个部件,读屏名随应用语言。 */
function EntityFilterIcon({ filter, testId, active }: { filter: EntityFilter; testId: string; active: boolean }) {
  const labels = useEntityColumnLabels(filter);
  return <HeaderTriggerIcon testId={testId} active={active} glyph="filter" label={labels.filter} />;
}

type DropdownProps = FilterDropdownProps & { filter: EntityFilter; testId: string };

/** antd 的 `selectedKeys` → 选择器的单值。 */
function selectedIdOf(keys: FilterDropdownProps["selectedKeys"]): string | null {
  const first = keys[0];
  return first === undefined || first === "" ? null : String(first);
}

/**
 * 漏斗正文。选中直接 `confirm()`(单值筛选没有草稿可言,与表头枚举筛选的单选一致);
 * 选择器的下拉挂在 `document.body`,仍算漏斗「里面」(@rc-component/trigger 的子浮层登记,见 `dateRangeColumn`)。
 */
function EntityFilterDropdown({ filter, testId, selectedKeys, setSelectedKeys, confirm, clearFilters, visible }: DropdownProps) {
  const labels = useEntityColumnLabels(filter);
  const rootRef = useRef<HTMLDivElement>(null);
  // 打开漏斗即把焦点交给选择器:键盘用户直接输入关键字。
  useEffect(() => {
    if (visible) rootRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [visible]);
  const pick = (id: string | null) => {
    setSelectedKeys(id ? [id] : []);
    confirm();
  };
  const reset = () => {
    clearFilters?.();
    confirm();
  };
  return (
    <div ref={rootRef} className="w-72 space-y-2 p-2" data-test-id={testId}>
      {/* 表头选择器不接管外层 Field 的连线(antd 下拉不经 Portal 边界)。 */}
      <FieldControlProvider value={null}>
        {filter.renderPicker({ value: selectedIdOf(selectedKeys), onChange: pick, testId: `${testId}-picker`, placeholder: labels.placeholder })}
      </FieldControlProvider>
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={reset} testId={`${testId}-reset`}>
          {labels.reset}
        </Button>
      </div>
    </div>
  );
}
