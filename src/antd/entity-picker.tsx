"use client";

import { Select, type GetRef, type SelectProps } from "antd";
import { useCallback, useId, useMemo, type ReactElement, type ReactNode } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";

import type { ControlSize } from "../control-size";
import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import type { UiLocale } from "../label-locale";
import { useReportContentTexts } from "../primitives/content-sized";
import { useFieldContext, useFieldControl, type FieldControlState } from "../primitives/field-context";
import type { ChineseQuerySubject } from "../search/chinese-query";
import { useDefaultLabels } from "../use-default-labels";
import { useCreateOpen, useLatestHandler, useRecent, useSearchTriggers, useSelectedIds, useSelection, useStableList } from "./entity-picker-hooks";
import { buildOptions, optionContent, optionCountOf, ENTITY_VIRTUAL_THRESHOLD, withTypedOption, type OptionContentInput, type PickerOption } from "./entity-picker-options";
import { useEntityScope, withNounPlaceholder } from "./entity-picker-parent";
import type { ChangeMeta } from "./parent-scope";
import { ENTITY_PICKER_LABEL_CATALOG } from "./entity-picker-labels";
import { labelRenderOf, labelStateOf, missingIds, useLabelResolver, type EntityLabelState, type LabelSources, type ResolveLabels } from "./entity-picker-value-label";
import type { EntityRecentOptions } from "./entity-recent";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { SelectCreateFooter, type SelectCreateAction } from "./select-create-footer";
import { useCreateKeyboard, type CreateKeyboard } from "./select-create-keyboard";
import { useEntitySearch, type EntityLoad, type EntitySearch, type EntitySearchStatus } from "./use-entity-search";

export interface EntityPickerItem {
  id: string;
}

/** `renderOption` 的第二个参数。 */
export interface EntityPickerOptionContext {
  /** 输入框里的关键字(未 trim);用于 `HighlightText`。 */
  query: string;
}

export interface EntityPickerLabels {
  placeholder: string;
  /** 搜索中(防抖中 / 请求中)。 */
  loading: string;
  /** 没有匹配项。 */
  empty: string;
  /** 加载失败(显示在下拉里,不弹 toast)。 */
  failed: string;
  /** 已选 id 查无记录(已删除 / 无权限),请求都结束后显示在输入框里。 */
  unknown: string;
  /** 「最近使用」分组标题;不给则最近使用项不分组、直接排在最前。 */
  recent?: string;
  /** 依赖的父字段还没选时的占位(禁用态);缺省「请先选择…」,业务明确时写成「请先选择客户」。 */
  parentPlaceholder?: string;
  /** 业务对象名(如「客户」):没有自定义 `placeholder` 时占位为「搜索客户」。 */
  noun?: string;
  /** 带对象名的占位模板,`{noun}` 替换为 `noun`;缺省「搜索{noun}」。 */
  searchNoun?: string;
}

interface EntityPickerBaseProps<T extends EntityPickerItem> {
  /** 远程加载一页;新查询会中止上一请求(`signal`),晚到的旧结果一律丢弃。 */
  load: EntityLoad<T>;
  /** 选项与已选值显示的文字。 */
  getLabel(item: T): string;
  /** 给了就在客户端按 `rankChineseHits` 重排本页:完全相同 > 别名 > 名称 > 编码 > 拼音 > 首字母;未命中的保留在后。 */
  getSubject?(item: T): ChineseQuerySubject;
  /**
   * 下拉里的选项内容(如「姓名 · 部门」);已选值仍显示 `getLabel`。
   * 不给时选项显示 `getLabel` 并标出关键字命中(`HighlightText`,有 `getSubject` 时含拼音 / 首字母);
   * 自定义内容要高亮时在里面用 `HighlightText`,关键字取第二个参数的 `query`。
   */
  renderOption?(item: T, context: EntityPickerOptionContext): ReactNode;
  /**
   * 分组显示(如集团下的各实体、分厂):返回分组标题,`null` / 空串 = 不分组。同一标题的结果收进一个分组
   * (位置取排序后该组第一条出现处,组内按 `load` 给的顺序),只有一条的组照常分组;不分组的结果平铺在原位置。「最近使用」不分组。
   */
  groupOf?(item: T): string | null | undefined;
  /** 已选记录(编辑既有数据时传),让不在当前页的 id 也能显示名字。 */
  selectedItems?: readonly T[];
  /**
   * 按 id 补取名字:已选 id 在 `selectedItems` / `valueLabel` / 搜索结果里都找不到时调用(每个 id 只问一次)。
   * 请求在途显示 `labels.loading`(弱化);结束后仍找不到显示 `labels.unknown`。不给时找不到的 id 直接显示 `labels.unknown`
   * (搜索请求在途时仍画占位)。名字异步取回的宿主应给它,而不是晚些再塞 `selectedItems`。
   */
  resolveLabels?: ResolveLabels<T>;
  /** 默认 250ms。 */
  debounceMs?: number;
  /** 打开下拉时立即以空关键字搜一次,默认 true。 */
  searchOnOpen?: boolean;
  /** 不给选的 id;已选中的不受影响(否则该值会当场显示成空)。 */
  excludeIds?: readonly string[];
  /** 默认 true。 */
  allowClear?: boolean;
  /** 下拉底部钉一个「新建」入口(同 `FieldSelect`):点击关下拉并以搜索框文字回调 `onClick(query)`(宿主可据此预填),不选中任何选项;下拉开着时 Tab 移到入口(Shift+Tab 回搜索框、Esc 关下拉);无匹配 / 加载失败时与提示同屏。 */
  createAction?: SelectCreateAction;
  /**
   * 允许自由文本,默认 false;仅单选生效(多选忽略)。关键字与任何选项的 id / 名称都不相同时,
   * 追加一条「输入的文字」选项(搜索中排在最前,回车即采用),选中后 `onChange(文字, [])`。
   * 已保存的文本值回显时请传 `valueLabel`。
   */
  allowText?: boolean;
  disabled?: boolean;
  /** 只读展示:正文色文字(显示名字,不露编码),无下拉 / 箭头 / 清除、不加载;用于由上下文锁定 / 预填的值,不是灰掉的禁用态。 */
  readOnly?: boolean;
  /**
   * 父字段的当前值(宿主传已解析的父 id,选择器不认字段名)。给了这个 prop 即启用依赖:
   * 空(null / undefined / "" / [])→ 禁用并显示 `labels.parentPlaceholder`、不加载;
   * 从有值变成另一个值 / 变空(首次渲染之后)→ 清空当前值(单选 `onChange(null, [])`,多选 `[]`)并作废进行中的加载与旧结果;从空变成有值不清(编辑表单异步回填);
   * 父值有效且当前值为空(挂载时 / 刚清空)→ 立即以空关键字加载一次,恰好一项就自动选中(单选多选都是)。
   * `load` 仍由宿主闭包父 id 构造,父值变 → `load` 变。
   */
  parentValue?: unknown;
  /**
   * 带 `parentValue` 时,父值有效且候选恰好一项就自动选中(缺省 true,`onChange` 的 `meta.source` 为 `"auto"`)。
   * 宿主选中即预填其他字段、不希望自动选触发预填时可忽略 `auto`;写 `false` 则不自动选,也不主动加载(打开下拉才搜,同无父值时)。
   */
  autoSelect?: boolean;
  /** true:只标红;字符串:标红并在下方显示该文字。放在 `Field` 里时用 true,文字交给 Field。 */
  error?: boolean | string;
  /**
   * 最近使用,默认 false(不碰本地存储)。开启后空关键字时最近选过的排在最前。
   * 最近使用的记录直接取自本地存储,**不会**再经过 `load` 校验(已删除 / 停用的仍会列出);
   * 记录结构改版时用 `recent.parse` 校验旧数据。`getLabel` / `renderOption` 对某条记录抛错时跳过该条。
   */
  recent?: false | EntityRecentOptions<T>;
  /** 缺省取 `ENTITY_PICKER_LABEL_CATALOG`,逐键覆盖(业务对象明确时建议覆盖 `placeholder`)。 */
  labels?: Partial<EntityPickerLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 输入框 id,供 `<label htmlFor>` 关联。 */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  className?: string;
  /** 尺寸档 → antd `size`(sm small / md middle / lg large)。不给且所在 Field 也没给时不传 antd size,跟随 antd `ConfigProvider componentSize`(尺寸桥同步 ControlSizeProvider)。 */
  size?: ControlSize;
  /** → 根节点 `data-test-id`;子部件 `${testId}-error`(错误文字)、`${testId}-failed`(列表下方的失败提示)、`${testId}-create`(「新建」入口)。 */
  testId?: string;
}

export interface EntityPickerSingleProps<T extends EntityPickerItem> extends EntityPickerBaseProps<T> {
  multiple?: false;
  value?: string | null;
  /** 当前值的名字;选项还没搜回来时用它显示。解析失败、要显示编码时传 `valueLabel={id}`。 */
  valueLabel?: string;
  /** `items` 是本次能解析出的记录(0 或 1 条)。 */
  /** `meta.source`:`user` 用户操作,`auto` 父值联动(清空 / 唯一候选自动选中)。 */
  onChange(value: string | null, items: T[], meta: ChangeMeta): void;
}

export interface EntityPickerMultipleProps<T extends EntityPickerItem> extends EntityPickerBaseProps<T> {
  multiple: true;
  value?: readonly string[];
  /** 最多选几个。 */
  maxCount?: number;
  /** 输入框里最多显示几个标签,其余收成「+N」;缺省 `"responsive"`(按宽度,控件保持一行高)。 */
  maxTagCount?: number | "responsive";
  /** `items` 是本次能解析出名字的记录(按 value 顺序)。 */
  onChange(value: string[], items: T[], meta: ChangeMeta): void;
}

export type EntityPickerProps<T extends EntityPickerItem> = EntityPickerSingleProps<T> | EntityPickerMultipleProps<T>;

type OptionRender = NonNullable<SelectProps["optionRender"]>;
type PopupRender = NonNullable<SelectProps["popupRender"]>;

/** 手机粗指针下选项至少 44px 高;细指针不变。 */
const COARSE_OPTION_CLASS = "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center";

function statusText(status: EntitySearchStatus, labels: EntityPickerLabels): string {
  if (status === "failed") return labels.failed;
  return status === "loading" ? labels.loading : labels.empty;
}

function StatusContent({ status, labels }: { status: EntitySearchStatus; labels: EntityPickerLabels }) {
  return (
    <span data-part="status" data-status={status} className={status === "failed" ? "text-[rgb(var(--signal-ink))]" : undefined}>
      {statusText(status, labels)}
    </span>
  );
}

interface OptionRenderInput<T extends EntityPickerItem> extends OptionContentInput<T> {
  registry: ReadonlyMap<string, T>;
}

function optionRenderOf<T extends EntityPickerItem>(input: OptionRenderInput<T>) {
  const render: OptionRender = (option) => optionContent(input.registry.get(String(option.value)), option.label, input);
  return render;
}

/** 单选 / 多选差异:mode、maxCount、value。 */
function modeProps<T extends EntityPickerItem>(props: EntityPickerProps<T>, selectedIds: string[]) {
  // 多选:放不下的标签收成「+N」(responsive),控件保持一行高,同排字段的控件槽不被撑高。
  if (props.multiple) return { mode: "multiple" as const, maxCount: props.maxCount, maxTagCount: props.maxTagCount ?? ("responsive" as const), value: selectedIds };
  return { value: props.value ?? undefined };
}

/** 自身 aria-* 与所在 Field 的连线已由 useFieldControl 合并;这里再叠加自带错误文字与错误态。 */
function ariaProps(field: FieldControlState, error: boolean | string | undefined, ownErrorId: string | undefined) {
  const invalid = Boolean(error) || field.invalid;
  return {
    id: field.id,
    status: invalid ? ("error" as const) : undefined,
    "aria-invalid": invalid || undefined,
    "aria-required": field.required || undefined,
    "aria-describedby": [field.describedBy, ownErrorId].filter(Boolean).join(" ") || undefined,
  };
}

function ErrorText({ id, error, testId }: { id: string | undefined; error: boolean | string | undefined; testId?: string }) {
  if (!id || typeof error !== "string") return null;
  return (
    <span id={id} data-part="error" data-test-id={testId && `${testId}-error`} className="mt-1 block text-caption text-[rgb(var(--signal-ink))]">
      {error}
    </span>
  );
}

function toIds(next: string | string[] | null | undefined): string[] {
  if (Array.isArray(next)) return next;
  return next ? [next] : [];
}

/** 单选的已选值名字没到 / 查无记录时弱化显示(多选的标签各自状态不同,不整体弱化)。 */
function contentClassOf(state: EntityLabelState | undefined, multiple: boolean): string | undefined {
  return state && !multiple ? "text-ink-faint" : undefined;
}

/** 所在 Field 的 id / aria / 尺寸与自带错误文字 id。 */
function useFieldBinding<T extends EntityPickerItem>(props: EntityPickerProps<T>) {
  const baseId = useId();
  const ownErrorId = typeof props.error === "string" && props.error ? `${baseId}-error` : undefined;
  const fieldContext = useFieldContext();
  const field = useFieldControl({
    id: props.id,
    size: props.size,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
    "aria-required": props["aria-required"],
  });
  // antd size 只在自身 / 所在 Field 显式给出时下发;其余交给 antd ConfigProvider componentSize
  // (EasyAntdConfig / FilterBar 经尺寸桥同步 ControlSizeProvider),与 withField 适配件一致。
  return { field, ownErrorId, explicitSize: props.size ?? fieldContext?.size };
}

/** 缺省文案 + `noun` 占位;宿主 `labels` 浅相等时返回同一个对象。 */
function usePickerLabels<T extends EntityPickerItem>(rawProps: EntityPickerProps<T>): EntityPickerLabels {
  const merged = useDefaultLabels(ENTITY_PICKER_LABEL_CATALOG, rawProps.labels, rawProps.locale);
  const ownPlaceholder = rawProps.labels?.placeholder !== undefined;
  return useMemo(() => withNounPlaceholder(ownPlaceholder, merged), [merged, ownPlaceholder]);
}

interface OptionsInput<T extends EntityPickerItem> {
  props: EntityPickerProps<T>;
  labels: EntityPickerLabels;
  search: EntitySearch<T>;
  recentItems: readonly T[];
  selectedIds: readonly string[];
  excludeIds: readonly string[] | undefined;
  searchText: string;
}

/** 下拉选项:输入不变时同一个数组(antd 按身份比较,宿主表单重渲染不重建选项列表)。 */
function usePickerOptions<T extends EntityPickerItem>({ props, labels, search, recentItems, selectedIds, excludeIds, searchText }: OptionsInput<T>): PickerOption[] {
  const { getLabel, getSubject, groupOf } = props;
  const recentLabel = labels.recent;
  const { query, items } = search;
  const listed = useMemo(
    () => buildOptions({ query, results: items, recentItems, selectedIds, props: { getLabel, getSubject, groupOf, excludeIds, labels: { recent: recentLabel } } }),
    [excludeIds, getLabel, getSubject, groupOf, items, query, recentItems, recentLabel, selectedIds],
  );
  const freeText = props.allowText === true && !props.multiple;
  const searching = search.status === "loading";
  return useMemo(() => (freeText ? withTypedOption(listed, searchText, searching) : listed), [freeText, listed, searchText, searching]);
}

interface ValueLabelInput<T extends EntityPickerItem> {
  props: EntityPickerProps<T>;
  labels: EntityPickerLabels;
  registry: ReadonlyMap<string, T>;
  typed: ReadonlySet<string>;
  selectedIds: readonly string[];
  searching: boolean;
}

/** 已选 id 能给出的名字(记录 → `resolveLabels` 结果 → `valueLabel` → 自由文本);解析不出时 null。 */
function selectedNameOf<T extends EntityPickerItem>({ props, registry, resolved, typed }: LabelSources<T>, id: string): string | null {
  const item = registry.get(id) ?? resolved.get(id);
  if (item) {
    try {
      const label = props.getLabel(item);
      return typeof label === "string" ? label : null;
    } catch {
      return null;
    }
  }
  if (props.valueLabel && id === props.value) return props.valueLabel;
  return typed.has(id) ? id : null;
}

/**
 * 报给按内容定宽表格列(`EditableColumn.fit`)的文字:占位与单选的已选名字。搜索结果随输入变,不报(列宽不跟着输入跳);
 * 多选是标签块,不报。
 */
function useReportPickerTexts<T extends EntityPickerItem>(sources: LabelSources<T>, selectedIds: readonly string[], placeholder: string, size: ControlSize | undefined) {
  const texts = sources.props.multiple ? null : [placeholder, ...selectedIds.map((id) => selectedNameOf(sources, id))];
  useReportContentTexts(texts, size);
}

/** 已选值的名字(labelRender)与「名字没到 / 查无记录」状态;输入不变时 labelRender 身份不变。 */
function useValueLabels<T extends EntityPickerItem>({ props, labels, registry, typed, selectedIds, searching }: ValueLabelInput<T>) {
  const { getLabel, multiple } = props;
  const value = props.multiple ? undefined : props.value;
  const valueLabel = props.multiple ? undefined : props.valueLabel;
  // 补取前的「已解析」为空表;每个实例一份,身份恒定。
  const noneResolved = useMemo(() => new Map<string, T>(), []);
  const known = useMemo(
    () => ({ props: { getLabel, multiple, value, valueLabel }, registry, typed, resolved: noneResolved }),
    [getLabel, multiple, noneResolved, registry, typed, value, valueLabel],
  );
  const missing = useMemo(() => missingIds(known, selectedIds), [known, selectedIds]);
  const resolver = useLabelResolver(props.resolveLabels, missing);
  const pending = resolver.pending || searching;
  const sources = useMemo(() => ({ ...known, resolved: resolver.resolved }), [known, resolver.resolved]);
  const labelRender = useMemo(() => labelRenderOf(sources, labels, pending), [labels, pending, sources]);
  // 名字没到 / 查无记录:文字是 `labels.loading` / `labels.unknown`,单选时弱化显示;状态挂在根节点上。
  const labelState = useMemo(() => labelStateOf(sources, selectedIds, pending), [pending, selectedIds, sources]);
  useReportPickerTexts(sources, selectedIds, labels.placeholder, props.size);
  return { labelRender, labelState };
}

interface PopupInput {
  failed: boolean;
  labels: EntityPickerLabels;
  testId: string | undefined;
  create: SelectCreateAction | undefined;
  /** 搜索框文字,点「新建」时交给 `onClick`。 */
  query: string;
  onClose(): void;
  keyboard: Pick<CreateKeyboard, "buttonRef" | "focusInput" | "leave" | "onFooterFocus">;
}

/** 下拉:菜单 + 失败提示(已有选项时)+「新建」入口,一个 popupRender 组合。 */
function usePopupRender({ failed, labels, testId, create, query, onClose, keyboard }: PopupInput): PopupRender {
  const { buttonRef, focusInput, leave, onFooterFocus } = keyboard;
  return useCallback(
    (menu: ReactElement) => {
      if (!failed && !create) return menu;
      return (
        <>
          {menu}
          {failed ? <FailedNote labels={labels} testId={testId} /> : null}
          {create ? (
            <SelectCreateFooter
              action={create}
              onClose={onClose}
              query={query}
              buttonRef={buttonRef}
              onReturn={focusInput}
              onLeave={leave}
              onFocusChange={onFooterFocus}
              testId={testId}
            />
          ) : null}
        </>
      );
    },
    [buttonRef, create, failed, focusInput, labels, leave, onClose, onFooterFocus, query, testId],
  );
}

/** 宿主多半传内联 `createAction`:按 `label` 与最新的 `onClick` 组装,身份只随 `label` 变。 */
function useCreateAction<T extends EntityPickerItem>(props: EntityPickerProps<T>): SelectCreateAction | undefined {
  const label = props.createAction?.label;
  const onClick = useLatestHandler((query: string) => props.createAction?.onClick(query));
  return useMemo(() => (label === undefined ? undefined : { label, onClick }), [label, onClick]);
}

/**
 * 远程实体选择器(客户 / 人员 / 产品……):antd `Select` + 防抖远程搜索。
 *
 * 默认:防抖 250ms、打开即搜空关键字、新查询中止旧请求且丢弃晚到的结果、输入法组字中不搜(上屏后搜一次)、
 * 已选 id 不在当前页时仍显示名字(`selectedItems` / `valueLabel` / 搜过的记录,经 labelRender,不占选项;都解析不出时经 `resolveLabels` 补取,在途显示 `labels.loading`、查无记录显示 `labels.unknown`(单选弱化,根节点 `data-label-state`),读屏播报与 title 也绝不露出原始 id)、
 * 加载失败在下拉里提示(不弹 toast)、不读写本地存储(`recent` 显式开启)。`createAction` 在下拉底部钉「新建」入口(同 `FieldSelect`)。
 * 不带业务名的 UserPicker / CustomerPicker:宿主用它包一层,传 `load` 与文案。
 * 在 `FormField` 里缺省 1 列;多选时放不下的标签收成「+N」。宿主包装件是自己的组件,不继承这个缺省(没标记时也是 1 列):
 * 名称长的(客户法定名称等,单选)用 `withFormFieldDefaultSpan(CustomerPicker, 2, { minSpan: 1 })`:有空位 2 列,收成 1 列能省一行时 1 列;
 * 个别位置再显式写 `span`。已选值框的 `title` 是名字全文(1 列截断时悬停看全文)。
 * 宿主表单重渲染而各项输入不变时,传给 antd Select 的 props 身份不变(选项、渲染函数、回调都已 memo)。
 * 从 `@easy-enterprise/ui/antd` 导入。
 */
export const EntityPicker = /* @__PURE__ */ withFormFieldDefaultSpan(function EntityPicker<T extends EntityPickerItem>(rawProps: EntityPickerProps<T>) {
  const labels = usePickerLabels(rawProps);
  const props: EntityPickerProps<T> = { ...rawProps, labels };
  const search = useEntitySearch<T>({ load: props.load, debounceMs: props.debounceMs });
  const recent = useRecent<T>(props.recent);
  const triggers = useSearchTriggers({ search, searchOnOpen: props.searchOnOpen ?? true, multiple: props.multiple === true, onOpened: recent.refresh });
  const selectedIds = useSelectedIds(props);
  const selectedItems = useStableList(props.selectedItems);
  const { registry, typed, commit } = useSelection({
    props,
    selectedIds,
    selectedItems,
    results: search.items,
    recentItems: recent.items,
    pushRecent: recent.push,
    afterCommit: triggers.resetQuery,
  });
  const excludeIds = useStableList(props.excludeIds);
  const options = usePickerOptions({ props, labels, search, recentItems: recent.items, selectedIds, excludeIds, searchText: triggers.searchText });
  const { renderOption, getSubject, testId } = props;
  const { searchText, onSearch } = triggers;
  const optionRender = useMemo(() => optionRenderOf({ renderOption, getSubject, registry, query: searchText }), [getSubject, registry, renderOption, searchText]);
  const { labelRender, labelState } = useValueLabels({ props, labels, registry, typed, selectedIds, searching: search.status === "loading" });
  const create = useCreateAction(props);
  const opener = useCreateOpen(create !== undefined, triggers.onOpenChange);
  const keyboard = useCreateKeyboard({ active: create !== undefined && opener.open === true, close: opener.close });
  const popupRender = usePopupRender({ failed: search.status === "failed" && options.length > 0, labels, testId, create, query: searchText, onClose: opener.close, keyboard });
  const { field, explicitSize, ownErrorId } = useFieldBinding(props);
  const size = field.size;
  const scope = useEntityScope({ props, scoped: "parentValue" in rawProps, search, selectedIds, commit });
  const showSearch = useMemo(() => ({ filterOption: false as const, searchValue: searchText, onSearch }), [onSearch, searchText]);
  const notFoundContent = useMemo(() => <StatusContent status={search.status} labels={labels} />, [labels, search.status]);
  const contentClass = contentClassOf(labelState, props.multiple === true);
  const baseClassNames = useMemo(
    () => ({ content: contentClass, popup: { listItem: COARSE_OPTION_CLASS } }),
    [contentClass],
  );
  const { ref: setSelectRef, classNames } = useOwnedInputAutoComplete<GetRef<typeof Select>, typeof baseClassNames>({
    classNames: baseClassNames,
    deps: [props.multiple],
  });
  const onChange = useCallback((next: string | string[]) => commit(toIds(next)), [commit]);
  const valueIds = useMemo(() => [...selectedIds], [selectedIds]);

  return (
    <div data-part="entity-picker" data-test-id={testId} data-size={size} data-label-state={labelState} className={props.className ?? "w-full"}
      ref={keyboard.setRoot}
      {...triggers.compositionHandlers}
    >
      <Select<string | string[]>
        ref={setSelectRef}
        className="w-full"
        data-field-block=""
        size={explicitSize ? ANTD_CONTROL_SIZE[explicitSize] : undefined}
        {...modeProps(props, valueIds)}
        {...ariaProps(field, props.error, ownErrorId)}
        showSearch={showSearch}
        allowClear={props.allowClear ?? true}
        options={options}
        optionRender={optionRender}
        labelRender={labelRender}
        notFoundContent={notFoundContent}
        popupRender={popupRender}
        // 下拉与输入框同宽:手机上输入框占满一行,下拉也就占满一行。
        popupMatchSelectWidth
        // 一页通常 20 条左右,不需要虚拟滚动;选项超过阈值(整库一次拉回)才自动开,分组标题照常显示。
        virtual={optionCountOf(options) > ENTITY_VIRTUAL_THRESHOLD}
        classNames={classNames}
        open={opener.open}
        onOpenChange={opener.onOpenChange}
        onChange={onChange}
        {...scope.selectProps}
      />
      <ErrorText id={ownErrorId} error={props.error} testId={testId} />
    </div>
  );
}, 1);

/** 已有选项(最近使用 / 已选)时,失败提示放在列表下方,否则用户看不到。 */
function FailedNote({ labels, testId }: { labels: EntityPickerLabels; testId?: string }) {
  return (
    <div data-part="failed" data-test-id={testId && `${testId}-failed`} className="px-3 py-2 text-caption">
      <StatusContent status="failed" labels={labels} />
    </div>
  );
}
