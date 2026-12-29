"use client";

/**
 * `FieldSelect` 的内核(antd `Select` + 库的补充):
 * - 多选 / 标签模式缺省 `maxTagCount="responsive"`;
 * - 缺省占位「请选择」;
 * - `createAction`:下拉底部钉一个「新建」入口,点击关下拉并以搜索框文字回调 `onClick(query)`,不选中选项,空选项时与空态同屏;
 *   下拉开着时 Tab 把焦点移到入口(不再选中高亮项),入口上 Shift+Tab 回搜索框、Esc 关下拉;
 * - `parentValue`:依赖父字段的选择 —— 父值为空禁用(占位「请先选择…」),父值从有值变成另一个值 / 变空时清空当前值(从空变成有值不清,编辑回填),
 *   父值有效、选项(加载完)恰好一项且当前值为空时自动选中;
 * - 已选值(单选 / 多选,只读与可编辑同一套)的名字取自全部选项(含禁用项)/ 见过的名字 / 宿主 `valueLabel` / `labelInValue` 给的 label,
 *   查无时「加载中 / 已删除或无权限」,绝不露取值(编码、id);`tags` 的取值是自由文字,照常显示;
 * - `readOnly`:正文色只读展示,不是灰掉的禁用态;任何变更入口(键盘删除、清除、父值联动)都不生效;
 * - 选项对象可带 `description`(标签下方第二行)与 `meta`(右对齐附注槽),只在下拉里显示,已选值框仍只有 `label`(见 `field-select-meta`);
 *   有选项带说明 / 附注且开了搜索(`showSearch` 或多选 / 标签模式)时,缺省搜索切换为按 label、字符串说明与取值过滤(含拼音 / 首字母),
 *   选项带 `subject`(检索主体,含拼音 / 首字母列)时同样接管搜索,按它过滤并按相关度排序;
 *   宿主给了 `optionFilterProp` 或 `filterOption`(含 `showSearch` 里的)即退出这一切换,按宿主的来;宿主给了 `optionRender` 则整个选项渲染归宿主;
 * - 非受控(`defaultValue` / 不给 `value`)且带 `parentValue` / `readOnly` 时由内核接管取值,选择、父值清空、自动选中走同一个提交入口,界面随之更新。
 * - 栅格外(筛选栏、工具条)的单选按最长选项与占位定宽,已选值不省略(见 `field-select-width`)。
 */

import { ConfigProvider, Select, type GetRef, type SelectProps } from "antd";
import { createElement, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type Ref } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";
import type { ControlSize } from "../control-size";
import type { UiLocale } from "../label-locale";
import { useReportContentTexts } from "../primitives/content-sized";
import { useDefaultLabels } from "../use-default-labels";
import { READ_ONLY_EMPTY, READ_ONLY_SELECT_CLASS, READ_ONLY_SELECT_HANDLERS, READ_ONLY_SELECT_PROPS } from "./field-read-only";
import {
  autoSelectArgs,
  clearArgs,
  displayLabel,
  hostLabelOf,
  isEmptyValue,
  pendingTextOf,
  resolveOptions,
  selectableOf,
  selectedLabelMap,
  selectedTitleOf,
  type SelectedTitleSource,
  type FieldSelectValueLabel,
  type LabelFallback,
  type ResolvedOption,
} from "./field-select-options";
import { FIELD_SELECT_LABEL_CATALOG, type FieldSelectLabels } from "./field-select-labels";
import { FIELD_SELECT_ANTD_KEYS } from "./field-select-props";
import { isMultipleMode, optionMetaProps } from "./field-select-meta";
import { useSelectContentWidth } from "./field-select-width";
import { isEmptyParent, parentKeyOf, useParentChange, type ChangeMeta, type ChangeSource } from "./parent-scope";
import { SelectCreateFooter, type SelectCreateAction } from "./select-create-footer";
import { useCreateKeyboard } from "./select-create-keyboard";

/** `FieldSelect` 在 antd `Select` 之上多出的 props。 */
export interface FieldSelectExtraProps {
  /** 下拉底部的「新建」入口(如「新建收货地点」);不必再写 `popupRender`。 */
  createAction?: SelectCreateAction;
  /**
   * 父字段的当前值(宿主传已解析的父 id;不写字段名)。给了这个 prop 即启用依赖:
   * 空(null / undefined / "" / [])→ 禁用并显示 `parentPlaceholder`;从有值变成另一个值 / 变空(首次渲染之后)→ 清空当前值(多选 `[]`),从空变成有值不清(编辑表单异步回填);
   * 非空、`loading` 结束、选项恰好一项且当前值为空 → 自动选中(只在父值 / 选项变化时判断一次,用户清空后不再自动选回)。
   * 选项仍由宿主按父值取;父值刚变、新选项到达前请带 `loading`,免得旧选项被当成新父级的唯一项。
   */
  parentValue?: unknown;
  /**
   * 带 `parentValue` 时,父值有效且选项恰好一项就自动选中(缺省 true)。自动选中与父值联动清空时 `onChange` 的第三个参数
   * `meta.source` 为 `"auto"`(用户操作为 `"user"`),宿主要「用户选了才预填」时忽略 `auto`;写 `false` 不自动选。
   */
  autoSelect?: boolean;
  /** 父值为空时的占位;缺省「请先选择…」(`locale` 决定语言),业务明确时写成「请先选择客户」。 */
  parentPlaceholder?: string;
  /** 只读展示:正文色文字,无下拉 / 箭头 / 清除;显示选项里能解析出的名字。 */
  readOnly?: boolean;
  /**
   * 宿主已知的已选值名字(如单据快照里的名称),选项还没到 / 已不在选项里时显示它,而不是「加载中」/ 取值本身。
   * 单个名字只用于单选;多选给函数 `(value) => 名字`。选项里有这个值时以选项的 label 为准。
   */
  valueLabel?: FieldSelectValueLabel;
  /** 逐键覆盖缺省文案(`FIELD_SELECT_LABEL_CATALOG`)。 */
  labels?: Partial<FieldSelectLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 搜索输入框的原生 `autocomplete`;缺省 `"off"`,显式值原样生效。 */
  autoComplete?: string;
}

export type FieldSelectCoreProps = SelectProps & FieldSelectExtraProps;

type PopupRender = NonNullable<SelectProps["popupRender"]>;

/** 传给 antd `Select` 的属性:公开清单、Field 接线(`status` / `size` / `onChange`)与 `aria-*` / `data-*`;清单之外的(`popupRender`、`variant`…)即使被展开进来也不转发。 */
const FORWARDED_KEYS: ReadonlySet<string> = new Set<string>([...FIELD_SELECT_ANTD_KEYS, "status", "size", "onChange"]);

function forwardedSelectProps(rest: object): SelectProps & { "data-test-id"?: string } {
  const picked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rest)) {
    if (FORWARDED_KEYS.has(key) || key.startsWith("aria-") || key.startsWith("data-")) picked[key] = value;
  }
  return picked as SelectProps & { "data-test-id"?: string };
}

interface SelectValue {
  /** 当前有效值(受控取 `value`,非受控取内核记的值)。 */
  value: unknown;
  /** 内核接管取值:非受控且需要联动 / 只读。 */
  owned: boolean;
  /** 唯一的变更入口:用户选择、父值清空、自动选中都走这里。 */
  commit(value: unknown, option: unknown, source?: ChangeSource): void;
}

/** 有效值与提交入口。`manage`(带父值依赖或只读)且宿主没给 `value` 时,把非受控的选择框改成内核受控,联动才能真正改到界面。 */
function useSelectValue(select: SelectProps, manage: boolean): SelectValue {
  const [inner, setInner] = useState<unknown>(select.defaultValue);
  const owned = manage && !("value" in select);
  const commit = (value: unknown, option: unknown, source: ChangeSource = "user") => {
    if (owned) setInner(value);
    (select.onChange as ((value: unknown, option: unknown, meta: ChangeMeta) => void) | undefined)?.(value, option, { source });
  };
  return { value: owned ? inner : select.value, owned, commit };
}

interface ParentScopeInput {
  scoped: boolean;
  key: string;
  multiple: boolean;
  readOnly: boolean;
  autoSelect: boolean;
  /** 搜索框里有关键字:宿主可能正按它远程收窄选项,收窄到一项不是「唯一候选」。 */
  searching: boolean;
  select: SelectProps;
  options: readonly ResolvedOption[];
  control: SelectValue;
}

/** 自动选中暂停:无父范围、加载 / 搜索中、实际禁用、只读或关闭了自动选中。 */
function autoSelectIdle(input: ParentScopeInput, formDisabled: boolean): boolean {
  const { scoped, key, readOnly, autoSelect, searching, select } = input;
  if (!scoped || key === "" || searching || readOnly || !autoSelect) return true;
  return select.loading === true || select.disabled === true || formDisabled;
}

/**
 * 父值从有值变了清空当前值;父值有效、选项加载完恰好一项且值为空时自动选中(每组「父值 + 选项」只判断一次,
 * 离开父范围 / 重新加载时重置)。只读不清、不自动选。
 */
function useSelectParentScope(input: ParentScopeInput): void {
  const { scoped, key, multiple, select, options, control } = input;
  const labelInValue = select.labelInValue === true;
  const empty = isEmptyValue(control.value, multiple, labelInValue);
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  const cleared = useRef(false);
  useParentChange(scoped, key, () => {
    const current = latest.current;
    if (current.readOnly || isEmptyValue(current.control.value, multiple, labelInValue)) return;
    cleared.current = true;
    current.control.commit(...clearArgs(multiple), "auto");
  });
  const signature = selectableOf(options).map((option) => String(option.value)).join("\u0000");
  const applied = useRef<string | null>(null);
  // 实际禁用态含 antd `Form disabled`(保存中 / 只读):禁用时不自动写值。
  const { componentDisabled: formDisabled } = ConfigProvider.useConfig();
  const idle = autoSelectIdle(input, formDisabled);
  useEffect(() => {
    // 离开父范围(父值变空):新的一代,之后重新进入同一个父值也要重新判断。加载中 / 搜索中只暂停判断,不重置。
    if (!scoped || key === "") {
      applied.current = null;
      cleared.current = false;
    }
    if (idle) return;
    const mark = `${key}\u0001${signature}`;
    if (!empty) {
      // 父值变了、旧值正在被清空:等清空后的那次渲染再判断;其余情形(编辑既有值)只记下,之后用户清空不自动选回。
      if (!cleared.current) applied.current = mark;
      return;
    }
    if (applied.current === mark) return;
    applied.current = mark;
    cleared.current = false;
    const only = selectableOf(latest.current.options);
    const [one] = only;
    if (only.length === 1 && one) latest.current.control.commit(...autoSelectArgs(one, multiple, labelInValue), "auto");
  }, [scoped, key, idle, signature, empty, multiple, labelInValue]);
}

interface SearchState {
  searching: boolean;
  /** 搜索框当前文字(宿主受控 `searchValue` 优先)。 */
  text: string;
  /** 包过一层的搜索回调(宿主给了 `onSearch` / `showSearch.onSearch`,或有「新建」入口要拿关键字时才有),合并进 Select props。 */
  props: SelectProps;
  /** 多选关下拉时清掉记下的关键字(包一层 `onOpenChange`);不需要时为空对象。 */
  closeProps: SelectProps;
}

/** 搜索框是否开着:显式 `showSearch`,或多选 / 标签模式缺省开。 */
function isSearchable(select: SelectProps): boolean {
  if (select.showSearch !== undefined) return select.showSearch !== false;
  return isMultipleMode(select.mode);
}

/**
 * 跟踪搜索框关键字(宿主受控 `searchValue` 优先);宿主自己处理搜索(远程收窄选项)或有「新建」入口(`track`,要把关键字交给它)时才包回调。
 */
function useSearchText(select: SelectProps, track: boolean): SearchState {
  const [own, setText] = useState("");
  const config = searchConfigOf(select);
  const hostSearch = config?.onSearch ?? select.onSearch;
  const text = searchTextOf(select, config, own);
  const searching = text.trim() !== "";
  // 只为「新建」入口跟踪时,不可搜索的单选不挂回调(antd 会警告单独的 onSearch)。
  if (!hostSearch && !(track && isSearchable(select))) return { searching, text, props: {}, closeProps: {} };
  const onSearch = (value: string) => {
    setText(value);
    hostSearch?.(value);
  };
  const clear = () => setText("");
  const closeClears = clearsOnClose(select, config);
  // 关下拉清空时连搜索框一起受控:rc-select 多选关下拉(Esc)时自己不清,只清记下的会与框里文字对不上。
  const searchProps = searchCallbackProps(select, config, onSearch, closeClears ? own : undefined);
  return {
    searching,
    text,
    props: { ...searchProps, ...clearOnSelectProps(select, config, clear) },
    closeProps: closeClears ? clearOnCloseProps(select, clear) : {},
  };
}

/** 多选(`multiple`,不含 `tags`)且宿主没受控 `searchValue`。 */
function clearsOnClose(select: SelectProps, config: SearchConfig | undefined): boolean {
  return select.mode === "multiple" && searchTextOf(select, config, undefined) === undefined;
}

/**
 * 多选(`multiple`,不含 `tags`)关下拉时清空关键字(搜索框由本组件受控,一起清):rc-select 关下拉 / 失焦都不回调 onSearch,
 * 记下的关键字会过期。宿主受控 `searchValue` 时以宿主为准;`tags` 的输入在关时会落成标签,不动。
 */
function clearOnCloseProps(select: SelectProps, clear: () => void): SelectProps {
  const { onOpenChange } = select;
  return {
    onOpenChange: (open) => {
      if (!open) clear();
      onOpenChange?.(open);
    },
  };
}

function searchConfigOf(select: SelectProps): SearchConfig | undefined {
  return typeof select.showSearch === "object" ? select.showSearch : undefined;
}

/** 宿主受控 `searchValue`(`showSearch` 里的优先)> 自己记下的。 */
function searchTextOf<D extends string | undefined>(select: SelectProps, config: SearchConfig | undefined, own: D): string | D {
  return config?.searchValue ?? select.searchValue ?? own;
}

/** 宿主用顶层 `onSearch`(且没有 `showSearch` 对象)时照旧挂顶层,其余并进 `showSearch`;`searchValue` 给了就一并受控。 */
function searchCallbackProps(select: SelectProps, config: SearchConfig | undefined, onSearch: (value: string) => void, searchValue: string | undefined): SelectProps {
  const controlled = searchValue === undefined ? {} : { searchValue };
  return config || !select.onSearch ? { showSearch: { ...config, onSearch, ...controlled } } : { onSearch, ...controlled };
}

type SearchConfig = Exclude<SelectProps["showSearch"], boolean | undefined>;

/**
 * rc-select 在列表里选中 / 取消选中后自己清空搜索框却不回调 onSearch(单选总清,多选看 `autoClearSearchValue`,缺省清):
 * 跟着清掉记下的关键字,否则「新建」入口拿到的是已经不在框里的旧文字。宿主受控 `searchValue` 时以宿主为准(记下的只是后备)。
 */
function clearOnSelectProps(select: SelectProps, config: SearchConfig | undefined, clear: () => void): SelectProps {
  const autoClear = config?.autoClearSearchValue ?? select.autoClearSearchValue ?? true;
  if (isMultipleMode(select.mode) && !autoClear) return {};
  const { onSelect, onDeselect } = select;
  return {
    onSelect: (value, option) => {
      clear();
      onSelect?.(value, option);
    },
    onDeselect: (value, option) => {
      clear();
      onDeselect?.(value, option);
    },
  };
}

interface CreateFooter {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  popupRender?: PopupRender;
  ref?: Ref<SelectRef>;
  classNames?: SelectProps["classNames"];
}

type SelectRef = GetRef<typeof Select>;

/**
 * 有 `createAction` 时接管开合(宿主受控 `open` 时仍以宿主为准),在菜单下追加「新建」入口(`popupRender` 不在公开清单里,这里只组合菜单本身);
 * 下拉开着时 Tab 移到入口(不再选中高亮项),见 `useCreateKeyboard`。
 */
function useCreateFooter(
  select: SelectProps,
  action: SelectCreateAction | undefined,
  testId: string | undefined,
  query: string,
  autoComplete: string | undefined,
): CreateFooter {
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = select.open !== undefined;
  const open = controlled ? select.open : ownOpen;
  const onOpenChange = (next: boolean) => {
    if (!controlled) setOwnOpen(next);
    select.onOpenChange?.(next);
  };
  const keyboard = useCreateKeyboard({ active: action !== undefined && open === true, close: () => onOpenChange(false) });
  const searchable = Boolean(select.showSearch);
  const { ref, classNames } = useOwnedInputAutoComplete<SelectRef, SelectProps["classNames"]>({
    autoComplete,
    hostRef: (select as { ref?: Ref<SelectRef> }).ref,
    onRoot: keyboard.setRoot,
    classNames: select.classNames,
    deps: [select.mode, searchable],
  });
  if (!action) return { ref, classNames };
  const popupRender: PopupRender = (menu) => (
    <>
      {menu}
      <SelectCreateFooter
        action={action}
        onClose={() => onOpenChange(false)}
        query={query}
        buttonRef={keyboard.buttonRef}
        onReturn={keyboard.focusInput}
        onLeave={keyboard.leave}
        onFocusChange={keyboard.onFooterFocus}
        testId={testId}
      />
    </>
  );
  return { open, onOpenChange, popupRender, ref, classNames };
}

interface LabelInput {
  select: SelectProps;
  /** 选项里的名字(`selectedLabelMap`)与见过的名字。 */
  names: SelectedNames;
  optionCount: number;
  /** `valueLabel` 归一后的宿主名字。 */
  host: LabelFallback["host"];
  labels: FieldSelectLabels;
}

/** 随状态变的几项:父级为空时禁用、多选缺省折叠标签、单选的悬停全文。 */
function stateProps(
  select: SelectProps,
  state: { names: SelectedTitleSource; value: unknown; multiple: boolean; parentEmpty: boolean },
): Pick<SelectProps, "disabled" | "maxTagCount" | "title"> {
  return {
    // 只在确实要禁用时才给 `disabled`:显式 `false` 会盖掉 antd `Form disabled`(FormOverlay 保存中 / 只读)。
    disabled: select.disabled === true || state.parentEmpty ? true : undefined,
    maxTagCount: state.multiple && select.maxTagCount === undefined ? "responsive" : select.maxTagCount,
    title: select.title ?? selectedTitleOf(select, state.names, state.value, state.multiple),
  };
}

interface SelectedNames {
  known: ReadonlyMap<unknown, ReactNode>;
  seen: ReadonlyMap<unknown, ReactNode>;
}

/**
 * 已选值的名字表:取值 → 名字按选项身份只建一次(大目录 × 多选不逐项 `find`);
 * 见过的名字缓存(选项后来被换掉 / 清空,已选值仍显示名字)只在名字表换了时合并一次。
 */
function useSelectedNames(select: SelectProps, options: readonly ResolvedOption[]): SelectedNames {
  const { options: data, children, fieldNames, optionLabelProp } = select;
  // `options` 由这几项派生(每次渲染都是新数组),按它们判断选项是否换了。
  const known = useMemo(() => selectedLabelMap(options, optionLabelProp), [data, children, fieldNames?.value, fieldNames?.label, fieldNames?.options, optionLabelProp]);
  const seen = useRef(new Map<unknown, ReactNode>());
  useEffect(() => {
    for (const [value, label] of known) seen.current.set(value, label);
  }, [known]);
  return { known, seen: seen.current };
}

/**
 * 已选值的名字(只读与可编辑同一套,见 `displayLabel`):rc-select 找不到选项时会画 `String(value)`,选项异步加载的编码 / id 取值就会先露出来。
 * 可编辑时宿主自己给了 `labelRender` 以宿主为准。
 */
function selectionLabelRender({ select, names, optionCount, host, labels }: LabelInput): SelectProps["labelRender"] {
  // tags:取值是用户自由输入的文字,没有对应选项也照常显示它(FieldSelect 不支持 combobox,自由输入走 FieldAutoComplete)。
  const freeText = (select.mode as string | undefined) === "tags";
  const text = pendingTextOf({ loading: select.loading, optionCount, freeText }, labels);
  return (item) => displayLabel(item, names.known, names.seen, { host, text });
}

function readOnlyProps(select: SelectProps, empty: boolean, labelRender: SelectProps["labelRender"]): SelectProps {
  return {
    ...READ_ONLY_SELECT_PROPS,
    ...READ_ONLY_SELECT_HANDLERS,
    className: [select.className, READ_ONLY_SELECT_CLASS].filter(Boolean).join(" "),
    placeholder: empty ? READ_ONLY_EMPTY : undefined,
    labelRender,
  };
}

/** antd `size`(Field 接线后下发的)→ 尺寸档;没下发时跟随 `ControlSizeProvider`。 */
const ANTD_SIZE_TO_CONTROL: Readonly<Record<string, ControlSize | undefined>> = { small: "sm", middle: "md", medium: "md", large: "lg" };

function reportSizeOf(select: SelectProps): ControlSize | undefined {
  return select.size ? ANTD_SIZE_TO_CONTROL[select.size] : undefined;
}

function plainText(node: unknown): string | null {
  if (typeof node === "number") return String(node);
  return typeof node === "string" ? node : null;
}

/** 报给按内容定宽表格列(`EditableColumn.fit`)的文字:占位、宿主给的名字与各选项的显示文字;多选是标签块,不报。 */
function reportTextsOf(select: SelectProps, options: readonly ResolvedOption[], extra: readonly unknown[]): (string | null)[] | null {
  if (isMultipleMode(select.mode)) return null;
  const labelProp = select.optionLabelProp;
  const shown = options.map((option) => {
    const raw = (option.raw ?? {}) as Record<string, unknown>;
    return plainText(labelProp ? raw[labelProp] : option.label) ?? plainText(raw.title);
  });
  return [...extra.map(plainText), ...shown];
}

function placeholderOf(select: SelectProps, labels: FieldSelectLabels, parent: { empty: boolean; text?: string }): ReactNode {
  if (parent.empty) return parent.text ?? labels.parentPlaceholder;
  return select.placeholder ?? labels.placeholder;
}

export function FieldSelectCore(props: FieldSelectCoreProps & { "data-test-id"?: string }) {
  const { parentValue, parentPlaceholder, createAction, readOnly = false, autoSelect = true, locale, labels: ownLabels, valueLabel, autoComplete, ...rest } = props;
  const select = forwardedSelectProps(rest);
  const labels = useDefaultLabels(FIELD_SELECT_LABEL_CATALOG, ownLabels, locale);
  const multiple = isMultipleMode(select.mode);
  const scoped = "parentValue" in props;
  const parentEmpty = scoped && isEmptyParent(parentValue);
  const options = resolveOptions(select);
  const control = useSelectValue(select, scoped || readOnly);
  const search = useSearchText(select, createAction !== undefined);
  useSelectParentScope({ scoped, key: parentKeyOf(parentValue), multiple, readOnly, autoSelect, searching: search.searching, select, options, control });
  const footer = useCreateFooter({ ...select, ...search.closeProps }, createAction, select["data-test-id"], search.text, autoComplete);
  const names = useSelectedNames(select, options);
  const empty = isEmptyValue(control.value, multiple, select.labelInValue === true);
  const labelRender = selectionLabelRender({ select, names, optionCount: options.length, host: hostLabelOf(valueLabel, multiple), labels });
  const contentWidth = useSelectContentWidth({ select, options, placeholder: placeholderOf(select, labels, { empty: parentEmpty }), skip: scoped || readOnly, multiple });
  useReportContentTexts(() => reportTextsOf(select, options, [placeholderOf(select, labels, { empty: parentEmpty, text: parentPlaceholder }), valueLabel]), reportSizeOf(select));
  const own: SelectProps = {
    ...select,
    ...contentWidth,
    ...search.closeProps,
    ...footer,
    ...search.props,
    ...optionMetaProps({ ...select, ...search.props }, options),
    ...(control.owned ? { value: control.value, defaultValue: undefined } : {}),
    onChange: (value: unknown, option: unknown) => control.commit(value, option),
    placeholder: placeholderOf(select, labels, { empty: parentEmpty, text: parentPlaceholder }),
    ...stateProps(select, { names: { options, known: names.known }, value: control.value, multiple, parentEmpty }),
    labelRender: select.labelRender ?? labelRender,
    ...(readOnly ? readOnlyProps(select, empty, labelRender) : {}),
  };
  return createElement(Select as ComponentType<SelectProps>, own);
}
