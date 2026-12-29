"use client";

import { ConfigProvider, type SelectProps } from "antd";
import { useEffect, useRef } from "react";

import type { EntityPickerItem, EntityPickerLabels, EntityPickerProps } from "./entity-picker";
import { READ_ONLY_EMPTY, READ_ONLY_SELECT_CLASS, READ_ONLY_SELECT_HANDLERS, READ_ONLY_SELECT_PROPS } from "./field-read-only";
import { isEmptyParent, parentKeyOf, type ChangeSource } from "./parent-scope";
import type { EntitySearch } from "./use-entity-search";

export interface EntityParentInput<T extends EntityPickerItem> {
  /** 宿主给了 `parentValue`(即使值为空)才启用依赖。 */
  scoped: boolean;
  parentValue: unknown;
  /** 能加载:非禁用、非只读。 */
  active: boolean;
  /** 只读:锁定的值不被父值变化清空、不被自动选中。 */
  readOnly: boolean;
  search: EntitySearch<T>;
  valueEmpty: boolean;
  /** 清空当前值(单选 `null` / 多选 `[]`)。 */
  /** 自动选中(缺省 true);false 不自动选也不主动加载。 */
  autoSelect: boolean;
  clearValue(): void;
  /** 选中这一项。 */
  pick(id: string): void;
  /** 不给选的 id。 */
  excluded: ReadonlySet<string>;
}

type ScopeAction = "idle" | "load" | "keep";

interface ScopeChange {
  key: string;
  active: boolean;
  /** 父值的键相对上一次变了。 */
  changed: boolean;
  /** 从有值变成另一个值 / 变空(从空变成有值是回填,不算)。 */
  replaced: boolean;
}

/** 父值变了:作废旧结果、清空旧值(只读不清);再定这次该空闲 / 重新加载 / 不动。 */
function applyScopeChange<T extends EntityPickerItem>(current: EntityParentInput<T>, change: ScopeChange): ScopeAction {
  if (change.changed) current.search.reset();
  if (change.replaced && !current.valueEmpty && !current.readOnly) current.clearValue();
  if (change.key === "" || !change.active) return "idle";
  return current.autoSelect && (change.replaced || current.valueEmpty) ? "load" : "keep";
}

/** 自动选中此刻是否仍允许:有父依赖、开着自动选、可用(非停用 / 只读)、父值非空。 */
function mayAutoPick<T extends EntityPickerItem>(current: EntityParentInput<T>): boolean {
  return current.scoped && current.autoSelect && current.active && !current.readOnly && parentKeyOf(current.parentValue) !== "";
}

/** 加载回来后:父范围、可用状态仍成立、值仍为空且恰好一项才自动选中。 */
function pickOnly<T extends EntityPickerItem>(current: EntityParentInput<T>, result: { status: string; query: string; items: readonly T[] }): void {
  if (!mayAutoPick(current) || result.status !== "ready" || result.query !== "" || !current.valueEmpty) return;
  const usable = result.items.filter((item) => !current.excluded.has(item.id));
  const [only] = usable;
  if (usable.length === 1 && only) current.pick(only.id);
}

/**
 * 依赖父字段的实体选择:父值从有值变成另一个值 / 变空 → 作废进行中的加载与旧结果、清空当前值(从空变成有值不清:编辑表单回填;只读不清);
 * 父值有效、选择器可用(非禁用 / 只读)且当前值为空(挂载时 / 刚清空 / 刚从停用变可用)→ 立即以空关键字加载一次;
 * 这次加载回来恰好一项(排除 `excludeIds`)且值仍为空、父范围与可用状态仍成立 → 自动选中。只认这次主动加载:用户之后清空再打开下拉不会被自动选回
 * (值的普通变化不重新加载)。变为停用 / 只读时作废还在途的这次加载。父值为空时不加载。
 */
function useEntityParentScope<T extends EntityPickerItem>(input: EntityParentInput<T>): void {
  const key = parentKeyOf(input.parentValue);
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  const pending = useRef(false);
  /** 已经为这个父值加载并处理过(选了或没选)的键:停用后再启用不重复加载 / 重选;离开父范围(变空)后清掉。 */
  const settled = useRef<string | null>(null);
  const previous = useRef(key);
  const { active } = input;
  useEffect(() => {
    const current = latest.current;
    if (!current.scoped) return;
    const before = previous.current;
    previous.current = key;
    const changed = before !== key;
    const action = applyScopeChange(current, { key, active, changed, replaced: changed && before !== "" });
    if (key === "") settled.current = null;
    if (action === "load" && settled.current !== key) {
      pending.current = true;
      current.search.run("");
    } else if (action === "idle") {
      // 变为停用 / 只读(父值没变):作废还在途的这次加载。
      if (pending.current && !changed) current.search.cancel();
      pending.current = false;
    }
  }, [key, active]);
  const { status, query, items } = input.search;
  useEffect(() => {
    if (!pending.current || status === "idle" || status === "loading") return;
    pending.current = false;
    if (status === "ready") settled.current = parentKeyOf(latest.current.parentValue);
    pickOnly(latest.current, { status, query, items });
  }, [status, query, items]);
}

interface EntityScopeInput<T extends EntityPickerItem> {
  props: EntityPickerProps<T>;
  /** 宿主传了 `parentValue`(即使值为空)。 */
  scoped: boolean;
  search: EntitySearch<T>;
  selectedIds: readonly string[];
  commit(ids: string[], source: ChangeSource): void;
}

export interface EntityScope {
  readOnly: boolean;
  /** 在 Select 上最后展开:`disabled` / `className` / `loading`,只读时再叠加无边框、不弹下拉等。 */
  selectProps: SelectProps;
}

/** 父字段依赖(`useEntityParentScope`)+ 只读展示:算出禁用态与要叠加到 antd Select 上的 props。 */
export function useEntityScope<T extends EntityPickerItem>({ props, scoped, search, selectedIds, commit }: EntityScopeInput<T>): EntityScope {
  const parentEmpty = scoped && isEmptyParent(props.parentValue);
  const readOnly = props.readOnly === true;
  const disabled = props.disabled === true || parentEmpty;
  // antd `Form disabled`(保存中 / 只读)也算禁用:不加载、不自动选中,在途结果回来时同样不写值。
  const { componentDisabled: formDisabled } = ConfigProvider.useConfig();
  useEntityParentScope({
    scoped,
    parentValue: props.parentValue,
    active: !disabled && !formDisabled && !readOnly,
    readOnly,
    search,
    valueEmpty: selectedIds.length === 0,
    autoSelect: props.autoSelect !== false,
    clearValue: () => commit([], "auto"),
    pick: (id) => commit([id], "auto"),
    excluded: new Set(props.excludeIds ?? []),
  });
  const placeholder = placeholderOf(props.labels, parentEmpty, readOnly && selectedIds.length === 0);
  return { readOnly, selectProps: scopeSelectProps(disabled, readOnly, placeholder, search.status === "loading") };
}

function scopeSelectProps(disabled: boolean, readOnly: boolean, placeholder: string, loading: boolean): EntityScope["selectProps"] {
  return {
    // 只在确实要禁用时才给 `disabled`:显式 `false` 会盖掉 antd `Form disabled`(FormOverlay 保存中 / 只读)。
    disabled: disabled ? true : undefined,
    placeholder,
    className: readOnly ? `w-full ${READ_ONLY_SELECT_CLASS}` : "w-full",
    loading: loading && !readOnly,
    ...(readOnly ? { ...READ_ONLY_SELECT_PROPS, ...READ_ONLY_SELECT_HANDLERS } : {}),
  };
}

/** 占位:只读且无值 →「—」;父值为空 →「请先选择…」;其余用(已按 `noun` 解析过的)`labels.placeholder`。 */
function placeholderOf(labels: Partial<EntityPickerLabels> | undefined, parentEmpty: boolean, emptyReadOnly: boolean): string {
  if (emptyReadOnly) return READ_ONLY_EMPTY;
  return (parentEmpty ? labels?.parentPlaceholder : labels?.placeholder) ?? "";
}

/** 宿主没自定义 `placeholder`(`ownPlaceholder` 为 false)且给了 `noun` 时,占位换成「搜索{noun}」(自定义占位优先)。 */
export function withNounPlaceholder(ownPlaceholder: boolean, merged: EntityPickerLabels): EntityPickerLabels {
  if (ownPlaceholder || !merged.noun) return merged;
  return { ...merged, placeholder: (merged.searchNoun ?? "{noun}").replace("{noun}", merged.noun) };
}
