"use client";

import {
  cloneElement,
  forwardRef,
  isValidElement,
  useCallback,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { inputAutoComplete } from "../autocomplete-default";
import { useControlSize, type ControlSize } from "../control-size";
import { CONTROL_INVALID_CLASS, CONTROL_SIZE_CLASS, CONTROL_STATE_CLASS, CONTROL_SURFACE_CLASS } from "../control-class-tokens";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { FIELD_LABEL_CATALOG, type FieldLabels } from "./field-labels";
import {
  FieldControlProvider,
  fieldAriaProps,
  useFieldControl,
  useFieldErrorDisplayOverride,
  useFieldLabelPlacementOverride,
  type FieldClaimOptions,
  type FieldControlContextValue,
  type FieldControlOwnProps,
  type FieldErrorDisplay,
} from "./field-context";
import { FieldStackRowProvider, useFieldStackRow, useRowFallbackClaim, type FieldStackRowContextValue } from "./field-stack-context";
import { FieldStart, FieldTop, type FieldWiring } from "./field-views";
import { useFormGridCellProps, useFormulaTerm, useInFormGrid, type FormGridMinSpan, type FormGridSpan } from "./form-grid-frame";
import { useFormLayout, type FieldLabelPlacement } from "./form-layout-context";

/** 宽度:`full`(默认)占满容器;`auto` 用原生固有宽度(筛选栏里并排);数字 = 固定像素宽,不超过容器。 */
export type ControlWidth = "full" | "auto" | number;

/** 原生字段共有的尺寸 / 宽度 props。原生 `size`(字符数)/ `width` 属性被这两项取代。 */
export interface ControlSizingProps {
  /** 尺寸档;缺省读所在 Field 的 `size` → `ControlSizeProvider`(FilterBar 内为 sm),都没有时 md(32px)。 */
  size?: ControlSize;
  /** 缺省 `full`。 */
  width?: ControlWidth;
}

/** 测试定位 → `data-test-id`(与直接写 `data-test-id` 等价,两者都给时 `testId` 优先)。 */
export interface ControlTestIdProps {
  testId?: string;
}

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "width"> & ControlSizingProps & ControlTestIdProps;
export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & ControlSizingProps & ControlTestIdProps;
export type TextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "size"> & ControlSizingProps & ControlTestIdProps;

/**
 * 原生字段的状态外观 —— 高度/圆角与 `CONTROL` / antd controlHeight 一致(尺寸由 `CONTROL_SIZE_CLASS` 给)。
 * 校验失败走 aria-invalid → `--signal` 描边与外环。
 */
const fieldState =
  `box-border ${CONTROL_SURFACE_CLASS} transition-colors ` +
  "placeholder:text-ink-faint placeholder:font-normal " +
  `${CONTROL_STATE_CLASS.hoverBorder} ${CONTROL_STATE_CLASS.focusBorder} focus:outline-none ` +
  `${CONTROL_INVALID_CLASS} ` +
  "disabled:opacity-50 disabled:cursor-not-allowed";

const WIDTH_CLASS = { full: "block w-full", auto: "inline-block w-auto max-w-full" } as const;

/** 宽度 → 类名 + 内联宽度;数字宽度与调用方 style 合并(调用方的 width 优先)。 */
function widthOf(width: ControlWidth, style: CSSProperties | undefined) {
  if (typeof width === "number") return { widthClass: "block max-w-full", style: { width, ...style } };
  return { widthClass: WIDTH_CLASS[width], style };
}

type NativeControlProps = ControlSizingProps & ControlTestIdProps & FieldControlOwnProps & { style?: CSSProperties };

/** 原生控件共用:尺寸 / 宽度 + 从所在 Field 取 id、aria-describedby / invalid / required。 */
function useNativeControl<P extends NativeControlProps>(props: P) {
  const { size, width = "full", style, testId, id, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required, ...rest } = props;
  const field = useFieldControl({ id, size, "aria-describedby": describedBy, "aria-invalid": invalid, "aria-required": required });
  // testId 跟在 rest 之后展开:同时给了 `data-test-id` 时 testId 优先。
  const testIdAttr = testId === undefined ? {} : { "data-test-id": testId };
  return { size: field.size, ...widthOf(width, style), aria: { ...fieldAriaProps(field), ...testIdAttr }, rest };
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input({ className = "", ...props }, ref) {
    const control = useNativeControl(props);
    return (
      <input
        ref={ref}
        className={`${control.widthClass} ${CONTROL_SIZE_CLASS[control.size].field} ${fieldState} ${className}`}
        style={control.style}
        data-size={control.size}
        {...control.rest}
        autoComplete={inputAutoComplete(props.autoComplete, props.type)}
        {...control.aria}
      />
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ className = "", rows = 3, ...props }, ref) {
    const control = useNativeControl(props);
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={`${control.widthClass} ${CONTROL_SIZE_CLASS[control.size].textarea} ${fieldState} resize-y ${className}`}
        style={control.style}
        data-size={control.size}
        {...control.rest}
        autoComplete={inputAutoComplete(props.autoComplete, undefined)}
        {...control.aria}
      />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select({ className = "", children, ...props }, ref) {
    const control = useNativeControl(props);
    return (
      <select
        ref={ref}
        className={`${control.widthClass} ${CONTROL_SIZE_CLASS[control.size].field} ${fieldState} pr-7 ${className}`}
        style={control.style}
        data-size={control.size}
        {...control.rest}
        {...control.aria}
      >
        {children}
      </select>
    );
  },
);

export { FieldLabel } from "./field-label";

export interface FieldProps {
  label?: ReactNode;
  /**
   * 字段说明(首选):标签后渲染一个 ?,hover / focus 打开说明浮层,触屏点按切换;正文同时挂到控件的
   * aria-describedby。凡是「这个字段是什么 / 怎么填 / 有什么后果」的解释都放这里,**不要**写成控件下方的一行字
   * —— 那会多占一行、让同一行的字段高低不齐。需有 `label`(? 跟在标签后)。
   */
  help?: ReactNode;
  /** 标签旁的自定义节点(如自带图标 / 链接的 InfoTooltip)。纯说明文字请用 `help`;两者同给时 ? 在前。 */
  info?: ReactNode;
  /**
   * 控件下方的短提示:只放格式 / 单位 / 计数(如「YYYY-MM」「单位:kg」「12/200」),单行,
   * ≤ 12 个汉字 / 约 24 个拉丁字符。中性信息,不带任何提醒色;有 `warning` / `error` 时让位。
   */
  hint?: ReactNode;
  /**
   * 警告:不拦保存、不算错误的提醒(「超出可发 20 kg」「高于常用税率」)。`FormField` 把 antd `warningOnly` 规则的第一条接到这里。
   * 与 `hint` 同一位置(占用它、警示色 `--status-pending-ink`);有 `error` 时让位给错误。
   * 浮出式(`errorDisplay="tooltip"`)时进浮层,控件槽描一圈警示色提醒(只有警告有这圈描边,中性提示 / 说明没有)。
   */
  warning?: ReactNode;
  /**
   * 控件下方的说明句:一句话讲清「怎么填 / 有什么后果」,≤ 40 个汉字,可折成两行。
   * 始终可见 —— 有 `error` 时错误行在前、说明在后;正文挂进控件的 aria-describedby。
   * 更长的背景解释放 `help`(?)。只用于单列表单 / 设置行:多列栅格里同行字段会被它撑得高低不齐,
   * 那里用 `help` + 短 `hint`(UI-RULES §1)。
   */
  description?: ReactNode;
  error?: ReactNode;
  /**
   * 错误(连同提示 / 说明)的显示方式;缺省按所在区域推导,宿主一般不用写:
   * - 紧凑行编辑区(EditableTable 表格形态的单元格、RepeatableRows 行内排版,库内经 `FieldErrorDisplayProvider` 提供)里
   *   没有可见标签的字段:`tooltip` —— 不占版面,控件红框(警告描警示色),错误 / 警告 / 提示 / 说明在悬停 / 聚焦控件时于上方浮出,所在行高度不随消息变化;
   *   读屏照样经 aria-describedby 读到;
   * - 其余(含区外单独用 `labelPlacement="hidden"` 的字段,如详情清单的编辑态、单字段行内编辑):`inline`,控件下方一行字。
   */
  errorDisplay?: FieldErrorDisplay;
  required?: boolean;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
  /**
   * 标签位置;优先于容器的覆盖(`FieldLabelPlacementProvider`)与所在 FormLayout 的设置,都未给时为 `top`。
   * `hidden` = 标签只给读屏(按 top 排布、不占位);`help` 的 ? 与 `info` 移到控件右侧,照常看得见、可聚焦。
   */
  labelPlacement?: FieldLabelPlacement;
  /**
   * 在所在 FormGrid / FormLayout 里跨几列:`1`(缺省)、`2`(长名称、标签输入、区间 / 日期时间)、`full` 整行(多行文本、地址、上传、勾选组、明细)。
   * 格子不长过跨度,行尾剩下的列留空。`FormField` 按所包的适配件给缺省(见 `Field*` 适配件文档)。标签在左(`labelPlacement="start"`)时一律整行
   * (字段宽含标签列)。单列栅格(< 30rem)里一律整行。只对栅格的直接格子生效(宿主自己包的 div 里不生效)。见 `FormGridSpan`。
   */
  span?: FormGridSpan;
  /**
   * 弹性下限:只对 `span={2}` 有意义。写 `1` 时,这个 2 列字段在「收成 1 列能把下一行唯一的字段提上来」时收成 1 列;
   * 下一行 ≥ 2 个字段 / 整行 / 没有下一行都不动。用于长名称的单值选择 / 输入(客户、供应商法定名称);区间、日期时间、标签输入不要写。
   * `FormField` 取控件 `withFormFieldDefaultSpan(X, 2, { minSpan: 1 })` 声明的缺省。
   */
  minSpan?: FormGridMinSpan;
  /** 下发给区内控件(原生、EntityPicker、antd 适配件)的尺寸;控件自身 size 优先。缺省跟随 ControlSizeProvider。 */
  size?: ControlSize;
  /** 文案逐键覆盖(? 按钮读屏名「说明：<标签>」/ "About <label>")。 */
  labels?: Partial<FieldLabels>;
  /** 默认文案语言;缺省跟随 `UiLocaleProvider`。 */
  locale?: UiLocale;
  /** `help` 的 ? 按钮为 `${testId}-help`,浮层为 `${testId}-help-content`。 */
  testId?: string;
}

type LabelableElementProps = {
  readonly id?: string;
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: boolean;
  readonly "aria-required"?: boolean;
};

const nativeLabelableElements = new Set(["button", "input", "meter", "output", "progress", "select", "textarea"]);

/** 原生可标注元素读不到上下文,仍由 Field 直接写入 id / aria-*。组件一律走 FieldControlContext。 */
function isNativeLabelable(child: ReactNode): child is ReactElement<LabelableElementProps> {
  return isValidElement(child) && typeof child.type === "string" && nativeLabelableElements.has(child.type);
}

function isComponentElement(child: ReactNode): boolean {
  return isValidElement(child) && typeof child.type !== "string";
}

function childIdOf(child: ReactNode): string | undefined {
  if (!isValidElement<{ id?: unknown }>(child)) return undefined;
  return typeof child.props.id === "string" ? child.props.id : undefined;
}

function wireControl(child: ReactElement<LabelableElementProps>, context: FieldControlContextValue): ReactNode {
  const own = child.props;
  return cloneElement(child, {
    ...(own.id ? {} : { id: context.id }),
    "aria-describedby": context.describedBy ?? own["aria-describedby"],
    "aria-invalid": context.invalid ? true : own["aria-invalid"],
    "aria-required": context.required ? true : own["aria-required"],
  });
}

/**
 * 错误优先于警告、警告优先于提示(同一位置,让位的不渲染、也不挂进 aria-describedby)。`help` 始终在最前,
 * 说明句(description)始终在最后(与画面顺序一致:提示 / 警告 / 错误行在前,说明句在后)。
 */
function messageIds(baseId: string, { help, hint, warning, error, description }: Pick<FieldProps, "help" | "hint" | "warning" | "error" | "description">) {
  const helpId = help ? `${baseId}-help` : undefined;
  const warningId = warning && !error ? `${baseId}-warning` : undefined;
  const hintId = hint && !error && !warning ? `${baseId}-hint` : undefined;
  const errorId = error ? `${baseId}-error` : undefined;
  const descriptionId = description ? `${baseId}-description` : undefined;
  const describedBy = [helpId, hintId, warningId, errorId, descriptionId].filter(Boolean).join(" ") || undefined;
  return { helpId, hintId, warningId, errorId, descriptionId, describedBy };
}

interface Claim {
  id: string;
  labelable: boolean;
  /** 控件根能写 `aria-required`;false 时必填由标签里的读屏文字表达。 */
  ariaRequired: boolean;
}

/** 控件登记实际 id(可能是控件自带的):先登记的生效,它卸载后由下一个顶上。 */
function useClaims() {
  const [claims, setClaims] = useState<readonly Claim[]>([]);
  const claim = useCallback((id: string, options?: FieldClaimOptions) => {
    const entry: Claim = { id, labelable: options?.labelable !== false, ariaRequired: options?.ariaRequired !== false };
    setClaims((current) => [...current, entry]);
    return () => setClaims((current) => current.filter((item) => item !== entry));
  }, []);
  return { claimed: claims[0] ?? null, claim };
}

/** 控件登记为不可被关联,且 `htmlFor` 没指向别处(`FormField` 转发的就是控件自己的 id):标签画成纯文字。 */
function isPlainLabel(claimed: Claim | null, htmlFor: string | undefined): boolean {
  return Boolean(claimed && !claimed.labelable && (!htmlFor || htmlFor === claimed.id));
}

/** 显式 htmlFor 永远优先(宿主自管 id,如文件框);其次控件登记的 id(不可被关联的容器控件登记后不写 for);再次按直接子元素推断。 */
function labelTarget(children: ReactNode, controlId: string, claimed: Claim | null, htmlFor: string | undefined): string | undefined {
  if (isPlainLabel(claimed, htmlFor)) return undefined;
  if (htmlFor) return htmlFor;
  if (claimed) return claimed.id;
  return isNativeLabelable(children) || isComponentElement(children) ? controlId : undefined;
}

/** 标签的关联目标与是否画成纯文字;没有标签两者都空。 */
function labelWiring(hasLabel: boolean, children: ReactNode, controlId: string, claimed: Claim | null, htmlFor: string | undefined) {
  if (!hasLabel) return { labelFor: undefined, labelPlain: false };
  return { labelFor: labelTarget(children, controlId, claimed, htmlFor), labelPlain: isPlainLabel(claimed, htmlFor) };
}

/** 控件写不了 aria-required(勾选组 / 分段切换):必填改由标签里的读屏文字表达,否则读屏听不到。 */
function requiredReaderText(claimed: Claim | null, requiredText: string | undefined): string | undefined {
  return claimed && !claimed.ariaRequired ? requiredText : undefined;
}

/**
 * 没有自己标签的 Field 放在 `FieldStackRow` 里:控件登记同时报给行(行标签指向控件),标签 id 取行标签。
 * 有自己标签时与行无关。
 */
function useRowLabelling(label: ReactNode, row: FieldStackRowContextValue | null, claim: NonNullable<FieldControlContextValue["claim"]>) {
  const target = label ? null : row;
  const forwarded = useCallback(
    (id: string, options?: FieldClaimOptions) => {
      const release = claim(id, options);
      const releaseRow = target?.claim(id, options);
      return () => {
        release();
        releaseRow?.();
      };
    },
    [claim, target],
  );
  return { row: target, rowLabelId: target?.labelId, claim: target ? forwarded : claim };
}

function useFieldWiring({ label, help, hint, warning, description, error, required, htmlFor, children, size, labels, locale }: FieldProps): FieldWiring {
  const generatedId = useId();
  const controlId = htmlFor ?? childIdOf(children) ?? generatedId;
  const { helpId, hintId, warningId, errorId, descriptionId, describedBy } = messageIds(controlId, { help: label ? help : undefined, hint, warning, error, description });
  const { claimed, claim: ownClaim } = useClaims();
  const { row, rowLabelId, claim } = useRowLabelling(label, useFieldStackRow(), ownClaim);
  // 原生 / 裸 antd 控件不登记:把预期 id 报给行(有控件登记后撤掉)。
  useRowFallbackClaim(row, claimed ? undefined : labelTarget(children, controlId, null, htmlFor));
  const invalid = Boolean(error);
  const isRequired = Boolean(required);
  const labelId = label ? `${controlId}-label` : rowLabelId;
  const context = useMemo<FieldControlContextValue>(
    () => ({ id: controlId, labelId, describedBy, invalid, required: isRequired, size, claim }),
    [controlId, labelId, describedBy, invalid, isRequired, size, claim],
  );
  const control = isNativeLabelable(children) ? wireControl(children, context) : children;
  const { labelFor, labelPlain } = labelWiring(Boolean(label), children, controlId, claimed, htmlFor);
  const text = useDefaultLabels(FIELD_LABEL_CATALOG, labels, locale);
  const requiredText = isRequired ? requiredReaderText(claimed, text.required) : undefined;
  return { labelFor, labelPlain, requiredText, helpId, hintId, warningId, errorId, descriptionId, control, context };
}

/** 标签在左时字段宽 = 标签列(6–10rem)+ 控件列:栅格里的 start 字段一律整行(设置行),不在栅格里时跨度本来就不生效。 */
function fieldSpanFor(span: FormGridSpan | undefined, placement: FieldLabelPlacement): FormGridSpan {
  return placement === "start" ? "full" : (span ?? 1);
}

/**
 * 栅格外的纵向节奏:直接放在 `<form>` 里、紧跟另一个字段的字段,上方留与栅格行距相同的间距(`--ui-gap-md`,即 FormGrid 缺省 `gap="md"`),
 * 不放进 FormGrid 的抽屉 / 对话框表单与栅格里的表单同一节奏。块级排布下外边距与宿主的外边距折叠取大,不叠加;
 * antd `layout="inline"` 的横排表单不受影响。完整字面量,Tailwind 才扫得到。
 */
const FIELD_STACK_CLASS = "[form:not(.ant-form-inline)>[data-part=field]+&]:mt-[var(--ui-gap-md,16px)]";

/**
 * 无标签字段的空标签带(只为与同行带标签的兄弟顶边对齐):`full` 永远整行 → 不渲染;其余跨度在栅格窄于 30rem(单列、每个字段整行)时隐藏;
 * 多列栅格里所在视觉行没有带标签的格子(如条件整行项把它挤到独占一行)时,栅格节点的布局副作用(`form-grid-frame.tsx` 的 `useFormGridUnlabeledRows`)
 * 给格子写 `data-form-row-unlabeled`,带随之隐藏。完整字面量,Tailwind 才扫得到。
 */
const LABEL_BAND_CLASS = "h-6 @max-[30rem]/workspace:hidden [[data-form-row-unlabeled]>&]:hidden";

/** 栅格里:跨度类 + 可能与兄弟同行时的空标签带;栅格外:纵向节奏类、不留带。 */
function gridLayout(inGrid: boolean, span: FormGridSpan, spanClass: string) {
  if (!inGrid) return { labelBand: undefined, spanClass: ` ${FIELD_STACK_CLASS}` };
  return { labelBand: span === "full" ? undefined : LABEL_BAND_CLASS, spanClass: spanClass ? ` ${spanClass}` : "" };
}

/** 错误显示方式:自身 `errorDisplay` → 没有可见标签(无标签 / 标签只给读屏)时取所在紧凑区的覆盖 → `inline`。 */
function errorDisplayOf(own: FieldErrorDisplay | undefined, placement: FieldLabelPlacement, hasLabel: boolean, region: FieldErrorDisplay | null): FieldErrorDisplay {
  if (own) return own;
  const labelVisible = hasLabel && placement !== "hidden";
  return !labelVisible && region ? region : "inline";
}

export function Field(props: FieldProps) {
  const layout = useFormLayout();
  const override = useFieldLabelPlacementOverride();
  const term = useFormulaTerm();
  const requested = props.labelPlacement ?? override ?? layout?.labelPlacement ?? "top";
  // 算式行里标签一律在上(`hidden` 照旧只给读屏):标签在左会把输入框挤出共享的控件轨道。
  const placement = term && requested === "start" ? "top" : requested;
  const errorDisplay = errorDisplayOf(props.errorDisplay, placement, Boolean(props.label), useFieldErrorDisplayOverride());
  const wiring = useFieldWiring(props);
  const resolvedSize = useControlSize(props.size);
  const span = fieldSpanFor(props.span, placement);
  // 栅格格子带上跨度(`data-form-span`):巡检 `form-grid-lines` 据此核对格子没有宽过跨度。
  const { className: spanClass, ...cellData } = useFormGridCellProps(span, props.minSpan);
  const view = { ...props, wiring, resolvedSize, errorDisplay, ...gridLayout(useInFormGrid(), span, spanClass), cellData };
  let body: ReactNode;
  if (term) body = <term.Term {...view} hiddenLabel={placement === "hidden"} formulaColumn={term.column} />;
  else body = placement === "start" ? <FieldStart {...view} /> : <FieldTop {...view} hiddenLabel={placement === "hidden"} />;
  return (
    <FieldControlProvider value={wiring.context}>
      <FieldStackRowProvider value={null}>
        {body}
      </FieldStackRowProvider>
    </FieldControlProvider>
  );
}
