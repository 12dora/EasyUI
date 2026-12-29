"use client";

/**
 * 表单字段 = 库的 `Field` 外观 + antd `Form.Item` 的取值 / 规则 / 校验。
 *
 *   <Form form={form} name="rule" onFinish={save}>
 *     <FormField name="title" label="名称" help="对外展示的名称" rules={[{ required: true }, { max: 40 }]}>
 *       <FieldInput />
 *     </FormField>
 *   </Form>
 *
 * - 取值、规则、联动(`dependencies`)、服务端报错回填(`useServerErrors` → `form.setFields`)都交给 antd Form;
 *   标签、必填星号、`help` 说明、错误文字、尺寸、testId 走库的 `Field`。
 * - 子节点是任一 `Field*` 适配件(或 `withField(...)` 包过的控件):id / aria / 错误态从 FieldControlContext 取,不必再写。
 *   裸 antd 控件(`<Input/>`)只拿到 id(标签能点)与出错时的 `status="error"`(红框,认哪些控件见 form-field-status.ts),没有 aria-describedby / aria-required —— 换成对应的 `Field*`。
 * - 必填星号:显式 `required` 优先,否则按 antd 从 `rules` 推出(含函数规则)。显式 `required` **只是标记**,
 *   不校验;要校验写 `rules={[{ required: true }]}`。
 * - 错误只显示第一条;antd 的 warningOnly 规则文案显示在提示位(有错误时让位给错误)。
 *   异步规则校验中保留上一次的错误,结果出来再换,不闪。
 * - 每个 FormField 都参与 antd 校验(无规则时挂一条恒通过的规则):改动字段(按 `validateTrigger`)或再次提交时,
 *   之前写入的错误(服务端回填、宿主 `setFields`)随重新校验清掉。
 * - `hidden`:只登记字段(取值 / 规则 / 联动 / 服务端回填照常),不渲染任何 DOM、无标签、没有控件子节点
 *   (替代宿主的 `initialValues` + 提交时合并、或藏在 `hidden` 容器里的控件);校验失败的文案没有行内位置,
 *   由 `useFormErrorSummary` 列进 `FormErrorSummary`(条目标签取 hidden 上的 `label`),滚动 / 聚焦则跳过它落在第一个可见出错字段。
 * - 控件内部要报的错(如文件选择被拒)走 `FormFieldEntityContext`(form-field-entity.ts:字段名 / 当前错误 / `setErrors`),这是唯一入口;
 *   不在 `FormField` 里的控件拿到 null,自行就地显示。
 * - 一个标签多个控件:放进 `FormFieldGroup`(见 form-field-group.tsx),成员 `FormField` 只渲染控件本身。
 * - 跨度:`span` 没写时取控件适配件声明的缺省(输入 / 选择 / 实体选择 / 日期 / 时间 / 数字 / 开关 / 勾选 / 颜色 1,区间 / 日期时间 / 标签输入 2,
 *   分段按选项文字估算,多行文本 / 地址 / 勾选组 / 单选行组 / 上传 / 穿梭框 full;格子不长过跨度);标签在左的字段整行;栅格里不占整行的字段都留一行标签带(无标签也留;`span="full"` 的无标签字段不留),控件槽与输入框同高,所以自带文字的勾选 / 开关与输入框同一条中线。控件槽里重置栅格上下文:控件(明细行、费用组)里的 FormField 不是栅格格子。
 * - 取值 prop:库的 `FieldCheckbox` 带标记,`FormField` 自动按 `checked` 注入,不必写 `valuePropName`;其他控件缺省 `value`。
 * - 内部是 `noStyle` 的 Form.Item,不渲染 antd 的标签 / 错误列表 / 布局;不要再把 FormField 包进带样式的 Form.Item。
 *   Form 上的 `layout` / `labelCol` / `colon` / `requiredMark` 不作用于 FormField(标签位置用 FormLayout / `labelPlacement`)。
 * - 控件 id = antd 字段 id(`scrollToField` / `focusField` 按它定位)。Form 没有 `name` 时 antd id 就是裸字段名,
 *   同页两张表单会重名,此时 FormField 再拼上本字段的唯一后缀;要用 antd 按 id 找元素的兜底,给 Form 起 `name`。
 *
 * 错误读法:本字段的校验状态取自它自己的 rc-field-form 字段实体(`Field` 的渲染函数收到的 `meta`:
 * errors / warnings / validating),不按路径查表 —— Form.List 插行、移行时路径会在渲染中途指向别的行,按实体读
 * 永远是本行自己的;实体的 meta 变了(值变、校验开始 / 结束、`setFields`、重置)它自己重渲染,任何调用时机都读到最新的。
 * 字段实体直接用 antd 自带的 `@rc-component/form` 的 `Field`(antd 的 Form.Item 不把 meta 交给子节点,
 * `useStatus` 又按状态档位缓存);它的上下文取自外层无名 Form.Item 渲染函数拿到的字段上下文(含 Form.List 前缀),
 * 显式提供,不依赖两份包是不是同一实例。antd 的字段 id 与 `scrollToField` / `focusField` 用的 ref 登记照 antd 做。
 */

import { Field as RcField, FieldContext, type FieldProps as RcFieldProps } from "@rc-component/form";
import { Form, type FormInstance, type FormItemProps } from "antd";
import { cloneElement, type ComponentProps, useId, useMemo, useState, type ReactElement, type ReactNode, type Ref } from "react";

import { Field, type FieldProps } from "../primitives/field";
import { useDefaultLabels } from "../use-default-labels";
import { FORM_FIELD_LABEL_CATALOG } from "./form-validate-messages-labels";
import { listPrefixOf } from "../form-name-path";
import { isBareStatusControl } from "./form-field-status";
import { FormFieldEntityContext, type FormFieldEntity } from "./form-field-entity";
import { FormFieldMember, useFormFieldGroup } from "./form-field-group";
import { HiddenFieldMark } from "./form-field-hidden";
import { formFieldDefaultMinSpanOf, formFieldDefaultSpanOf, formFieldValuePropOf } from "./form-field-traits";

/** `Field` 的外观 props;`error` 由 Form 给,`htmlFor` 用 antd 的字段 id(`scrollToField` 也按它定位)。 */
export type FormFieldChromeProps = Omit<FieldProps, "children" | "error" | "htmlFor">;

/** 注册 / 校验相关的 props(可见与隐藏两种形态共有)。 */
interface FormFieldRegistrationProps {
  /** 字段名(Form.List 内为相对名)。 */
  name: NonNullable<FormItemProps["name"]>;
  rules?: FormItemProps["rules"];
  /** 依赖字段变化时重新校验本字段(联动校验,如「结束日期不早于开始日期」)。 */
  dependencies?: FormItemProps["dependencies"];
  /** 缺省跟随 Form(antd 缺省 onChange)。 */
  validateTrigger?: FormItemProps["validateTrigger"];
  normalize?: FormItemProps["normalize"];
  /** store 值 → 注入控件的 props(同 antd `Form.Item`);给了就取代 `valuePropName`。 */
  getValueProps?: FormItemProps["getValueProps"];
  /** 控件 onChange 的参数 → 写入 store 的值(同 antd `Form.Item`)。 */
  getValueFromEvent?: FormItemProps["getValueFromEvent"];
  /** 字段初始值;整表初始值优先用 Form 的 `initialValues`。 */
  initialValue?: FormItemProps["initialValue"];
  /** 校验文案里的 `${label}`;缺省取文字 `label`,标签不是文字时为「此项」/ "This field"。 */
  messageLabel?: string;
}

export interface FormFieldVisibleProps extends FormFieldChromeProps, FormFieldRegistrationProps {
  hidden?: false;
  /**
   * 值注入到子节点的哪个 prop;缺省 `value`。库的 `FieldCheckbox` 自动用 `checked`(控件带标记),`FieldSwitch` 认 `value`,
   * 都不必写;只有宿主自己的控件值不在 `value` 上时才需要。
   */
  valuePropName?: string;
  /** 单个控件(`Field*` 适配件)。 */
  children: ReactElement;
}

/** 只登记不渲染:没有标签 / 控件 / 外观 props。 */
export interface FormFieldHiddenProps extends FormFieldRegistrationProps {
  hidden: true;
  /** 不渲染;只在 `useFormErrorSummary` 列出本字段的校验 / 服务端报错时作为条目标签,也是校验文案里的 `${label}`。 */
  label?: string;
  children?: undefined;
}

export type FormFieldProps = FormFieldVisibleProps | FormFieldHiddenProps;

type NamePath = (string | number)[];
type Rules = NonNullable<FormItemProps["rules"]>;

/** 外层无名 Form.Item 渲染函数拿到的字段上下文(rc-field-form 的 FieldContext;antd 的表单实例展开在里面)。 */
type AntdFieldContext = FormInstance & {
  /** antd 表单实例的内部字段:Form 的 name 与 `getFieldInstance` 用的 ref 登记。 */
  __INTERNAL__?: { name?: string; itemRef?: (name: NamePath) => (node: unknown) => void };
};

/** 本字段实体的校验状态(rc-field-form `Field` 渲染函数的 meta)。 */
interface FieldMeta {
  errors: ReactNode[];
  warnings: ReactNode[];
  validating: boolean;
  name: NamePath;
}

interface FormFieldControlProps {
  chrome: FormFieldChromeProps;
  control: ReactElement<Record<string, unknown>>;
  /** 字段实体给的 value / onChange / 校验触发回调。 */
  controlled: Record<string, unknown>;
  meta: FieldMeta;
  context: AntdFieldContext;
  rules: Rules | undefined;
}

const EMPTY: ReactNode[] = [];

/** 无规则的字段也参与校验:重新校验时清掉写入的错误。恒通过、无文案、不算必填。 */
const NO_RULES = [{ validator: () => Promise.resolve() }];

/** 外层无名 Form.Item 只为拿字段上下文,值变化不必重渲染(FormField 自身的 props 变化照常重渲染)。 */
const NEVER_UPDATE = () => false;

/** antd 对与 DOM 属性重名的字段名加的 id 前缀(同 antd `getFieldId`)。 */
const RESERVED_NAMES = ["parentNode"];

/** antd 的字段 id:`${formName}_${路径}`,Form 无 name 时为裸路径。 */
function antdFieldId(path: NamePath, formName: string | undefined): string | undefined {
  if (path.length === 0) return undefined;
  const joined = path.join("_");
  if (formName) return `${formName}_${joined}`;
  return RESERVED_NAMES.includes(joined) ? `form_item_${joined}` : joined;
}

/** Form.Item 注入的 onChange / onBlur… 与控件自身的同名回调都要调:先 Form(写值 / 校验),再宿主。 */
function composeHandlers(injected: Record<string, unknown>, own: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...injected };
  for (const [key, handler] of Object.entries(injected)) {
    const ownHandler = own[key];
    if (typeof handler !== "function" || typeof ownHandler !== "function" || handler === ownHandler) continue;
    merged[key] = (...args: unknown[]) => {
      (handler as (...a: unknown[]) => void)(...args);
      (ownHandler as (...a: unknown[]) => void)(...args);
    };
  }
  return merged;
}

function assignRef(ref: Ref<unknown> | undefined, node: unknown): void {
  if (typeof ref === "function") ref(node);
  else if (ref) (ref as { current: unknown }).current = node;
}

/** antd 的 ref 登记(`getFieldInstance` / `focusField` 用)与控件自己的 ref 同时生效。 */
function useComposedRef(formRef: Ref<unknown> | undefined, ownRef: Ref<unknown> | undefined): Ref<unknown> | undefined {
  return useMemo(() => {
    if (!formRef || !ownRef) return formRef ?? ownRef;
    return (node: unknown) => {
      assignRef(formRef, node);
      assignRef(ownRef, node);
    };
  }, [formRef, ownRef]);
}

/** 按路径登记控件 ref;路径(移行后的新下标)变了换一个登记函数,antd 先注销旧路径再登记新路径。 */
function useItemRef(context: AntdFieldContext, path: NamePath): Ref<unknown> | undefined {
  const itemRef = context.__INTERNAL__?.itemRef;
  const joined = JSON.stringify(path);
  return useMemo(() => itemRef?.(JSON.parse(joined) as NamePath), [itemRef, joined]);
}

/** 异步规则校验中(antd 先把错误清空)显示上一次校验完的错误,结果出来再换。 */
function useSettledErrors(errors: ReactNode[], validating: boolean): ReactNode[] {
  const [settled, setSettled] = useState(errors);
  if (!validating && settled !== errors) setSettled(errors);
  return validating && errors.length === 0 ? settled : errors;
}

/** Form 没有 name 时 antd id = 裸路径(含 antd 对保留名加的 `form_item_` 前缀),同页可能重名。 */
function isBareAntdId(antdId: string | undefined, joinedPath: string): boolean {
  return antdId === joinedPath || antdId === `form_item_${joinedPath}`;
}

/** 控件自带的 id(RangePicker 为 `{ start }`)。 */
function ownIdOf(id: unknown): string | undefined {
  if (typeof id === "string") return id;
  if (id && typeof id === "object" && "start" in id && typeof id.start === "string") return id.start;
  return undefined;
}

/** 标签 / 错误连线用的 id:控件自带的优先;否则 antd id,Form 无 name 时再拼唯一后缀。 */
function useControlId(antdId: string | undefined, ownId: unknown, joinedPath: string): string | undefined {
  const suffix = useId().replace(/[^\w-]/g, "");
  const own = ownIdOf(ownId);
  if (own) return own;
  return antdId && isBareAntdId(antdId, joinedPath) ? `${antdId}-${suffix}` : antdId;
}

/** 裸 antd 控件读不到 FieldControlContext,错误边框由 FormField 补 status;Field* 适配件自己处理,自带 status 优先。 */
function needsStatus(control: ReactElement<Record<string, unknown>>): boolean {
  return isBareStatusControl(control.type) && control.props.status === undefined;
}

/** 把字段实体给的 value / onChange、id、ref、错误边框接到控件上;返回克隆好的控件、它的 id 与第一条错误。 */
function useWiredControl({ control, controlled, meta, context }: Pick<FormFieldControlProps, "control" | "controlled" | "meta" | "context">) {
  const own = control.props;
  const shown = useSettledErrors(meta.errors.length > 0 ? meta.errors : EMPTY, meta.validating);
  const id = useControlId(antdFieldId(meta.name, context.__INTERNAL__?.name), own.id, meta.name.join("_"));
  const mergedRef = useComposedRef(useItemRef(context, meta.name), own.ref as Ref<unknown> | undefined);
  const controlProps: Record<string, unknown> = {
    ...composeHandlers(controlled, own),
    // 控件没带 id 时转发(适配件本来就用这个值;裸 antd 控件靠它让标签可点)。
    ...(id && own.id === undefined ? { id } : {}),
    ...(mergedRef ? { ref: mergedRef } : {}),
  };
  const error: ReactNode = shown[0];
  if (error !== undefined && needsStatus(control)) controlProps.status = "error";
  return { node: cloneElement(control, controlProps), id, error };
}

/** 给控件的字段实体上下文(控件内部要报的错经它写进本字段;见 form-field-entity.ts)。 */
function useFieldEntity(context: AntdFieldContext, meta: FieldMeta): FormFieldEntity {
  const joined = JSON.stringify(meta.name);
  return useMemo(
    () => ({
      name: JSON.parse(joined) as NamePath,
      errors: meta.errors,
      setErrors: (errors: string[]) => context.setFields([{ name: JSON.parse(joined) as NamePath, errors }]),
    }),
    [context, joined, meta.errors],
  );
}

/**
 * `Field` 的跨度与弹性下限:宿主写的 `span` 优先(此时控件标记的下限作废,只认显式 `minSpan`),否则取控件适配件声明的缺省
 * (区间 2、多行文本 full …,连同标记上的 `minSpan`),都没有时由 `Field` 取 `1`。显式 `minSpan` 永远优先。
 */
function spanOf(chrome: Pick<FormFieldChromeProps, "span" | "minSpan">, control: ReactElement<object>): Pick<FormFieldChromeProps, "span" | "minSpan"> {
  if (chrome.span !== undefined) return { span: chrome.span, minSpan: chrome.minSpan };
  return { span: formFieldDefaultSpanOf(control), minSpan: chrome.minSpan ?? formFieldDefaultMinSpanOf(control) };
}

/** 字段实体的渲染函数:收下 value / onChange 与本实体的 meta,渲染 Field 外观并把值交给真正的控件。 */
function FormFieldControl({ chrome, control, controlled, meta, context, rules }: FormFieldControlProps) {
  const group = useFormFieldGroup();
  const entity = useFieldEntity(context, meta);
  // 每次渲染重算:函数规则随 `dependencies` 变化(实体重渲染)时星号 / aria-required 跟着变。
  const required = rulesRequire(rules, context);
  const { node, id, error } = useWiredControl({ control, controlled, meta, context });
  // 组内成员:只渲染控件,标签 / 说明 / 错误归整组;成员把错误与必填上报给组。
  if (group) {
    return (
      <FormFieldEntityContext.Provider value={entity}>
        <FormFieldMember reporter={group} memberKey={JSON.stringify(meta.name)} error={error} warning={meta.warnings[0]} required={required} id={id}>
          {node}
        </FormFieldMember>
      </FormFieldEntityContext.Provider>
    );
  }
  // antd `warningOnly` 规则的第一条进 Field 的警告通道(警示色;浮出式时控件描警示色);宿主自己给的 `warning` 兜底。
  const warning = meta.warnings.length > 0 ? meta.warnings[0] : chrome.warning;
  return (
    <FormFieldEntityContext.Provider value={entity}>
      <Field {...chrome} {...spanOf(chrome, control)} warning={warning} htmlFor={id} required={chrome.required ?? required} error={error}>
        {node}
      </Field>
    </FormFieldEntityContext.Provider>
  );
}

/** 同 antd:规则(含函数规则)里有非 warningOnly 的 required 即为必填。 */
function rulesRequire(rules: Rules | undefined, context: FormInstance): boolean {
  return (rules ?? []).some((rule) => {
    const entity = typeof rule === "function" ? rule(context) : rule;
    return Boolean(entity?.required && !entity.warningOnly);
  });
}

/** 可见 / 隐藏两种形态的并集,取值相关的 prop 对隐藏形态缺省。 */
type FormFieldItemOwnProps = Omit<FormFieldVisibleProps, "messageLabel" | "hidden" | "children"> &
  Partial<Pick<FormFieldVisibleProps, "children">> & { hidden?: boolean };

interface FormFieldItemProps extends FormFieldItemOwnProps {
  context: AntdFieldContext;
  messageVariables: Record<string, string>;
}

function FormFieldItem({
  context,
  messageVariables,
  name,
  rules,
  dependencies,
  validateTrigger,
  valuePropName,
  getValueFromEvent,
  getValueProps,
  normalize,
  initialValue,
  hidden,
  children,
  ...chrome
}: FormFieldItemProps) {
  return (
    // 显式提供上下文:本库与 antd 解析到的 @rc-component/form 即使不是同一份也接得上。
    <FieldContext.Provider value={context as unknown as ComponentProps<typeof FieldContext.Provider>["value"]}>
      <RcField
        name={name}
        isListField={listPrefixOf(context).length > 0}
        rules={(rules && rules.length > 0 ? rules : NO_RULES) as RcFieldProps["rules"]}
        dependencies={dependencies}
        validateTrigger={validateTrigger}
        valuePropName={valuePropName ?? formFieldValuePropOf(children?.type) ?? "value"}
        getValueFromEvent={getValueFromEvent}
        getValueProps={getValueProps}
        normalize={normalize}
        initialValue={initialValue}
        messageVariables={messageVariables}
      >
        {(controlled, meta) =>
          hidden || !children ? (
            hidden ? <HiddenFieldMark form={context} path={(meta as FieldMeta).name} label={typeof chrome.label === "string" ? chrome.label : undefined} /> : null
          ) : (
            <FormFieldControl
              chrome={chrome}
              control={children as ReactElement<Record<string, unknown>>}
              controlled={controlled}
              meta={meta as FieldMeta}
              context={context}
              rules={rules}
            />
          )
        }
      </RcField>
    </FieldContext.Provider>
  );
}

export function FormField({ messageLabel, ...props }: FormFieldProps) {
  const { fallbackLabel } = useDefaultLabels(FORM_FIELD_LABEL_CATALOG);
  const label = messageLabel ?? (typeof props.label === "string" ? props.label : fallbackLabel);
  const messageVariables = useMemo(() => ({ label }), [label]);
  return (
    <Form.Item noStyle shouldUpdate={NEVER_UPDATE}>
      {(context) => <FormFieldItem {...props} context={context as AntdFieldContext} messageVariables={messageVariables} />}
    </Form.Item>
  );
}
