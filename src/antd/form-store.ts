/**
 * antd `Form`:与 `FormField` 配套的表单 store(`Form.useForm` / `Form.List` / `Form.useWatch` / `Form.Item`),
 * 宿主从 `@easy-enterprise/ui/antd/form-field`(或 `@easy-enterprise/ui/antd`)一处取,不再单独依赖 `antd`(门禁 `easy-ui/no-direct-antd-form`)。
 * 只多一个默认值:渲染的 `<form>` 缺省 `autoComplete="off"`(口径见 autocomplete-default.ts),显式值原样生效;
 * 其余属性、静态成员与泛型签名与 antd 完全一致。
 *
 *   import { Form, FormField, type FormInstance, type FormRule } from "@easy-enterprise/ui/antd";
 */
import { Form as AntdForm, type FormProps } from "antd";
import { createElement, type ComponentType } from "react";

import { formAutoComplete } from "../autocomplete-default";

/** 内部按非泛型签名渲染;对外的泛型签名由下面的 `typeof AntdForm` 断言保留。 */
const InnerForm = AntdForm as unknown as ComponentType<FormProps>;

function EasyForm(props: FormProps) {
  return createElement(InnerForm, { ...props, autoComplete: formAutoComplete(props.autoComplete) });
}

export const Form = /* @__PURE__ */ Object.assign(EasyForm, {
  Item: AntdForm.Item,
  List: AntdForm.List,
  ErrorList: AntdForm.ErrorList,
  Provider: AntdForm.Provider,
  useForm: AntdForm.useForm,
  useFormInstance: AntdForm.useFormInstance,
  useWatch: AntdForm.useWatch,
}) as unknown as typeof AntdForm;

export type { FormInstance, FormItemProps, FormListFieldData, FormListOperation, FormProps, FormRule } from "antd";
