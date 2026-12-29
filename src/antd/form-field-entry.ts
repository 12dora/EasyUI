/**
 * `@easy-enterprise/ui/antd/form-field` —— 表单骨架单独入口:antd `Form`(表单 store)、`FormField`、
 * 字段默认跨度 / 取值属性标记与服务端错误回填。具体控件从各自入口取(`./antd/field-input`、`./antd/field-select`……)。
 * `@easy-enterprise/ui/antd` 同名再导出。
 */

export {
  FormField,
  type FormFieldChromeProps,
  type FormFieldHiddenProps,
  type FormFieldProps,
  type FormFieldVisibleProps,
} from "./form-field";
export { Form, type FormInstance, type FormItemProps, type FormListFieldData, type FormListOperation, type FormProps, type FormRule } from "./form-store";
export { withFormFieldDefaultSpan, withFormFieldValueProp, type FormFieldDefaultSpan, type FormFieldDefaultSpanOptions } from "./form-field-traits";
export {
  serverFieldPath,
  useServerErrors,
  type ServerErrorsController,
  type ServerErrorsResult,
  type ServerFieldError,
  type ServerFieldErrors,
  type ServerFieldPath,
  type UseServerErrorsOptions,
} from "./form-field-server-errors";
export { FORM_FIELD_LABEL_CATALOG, FORM_VALIDATE_MESSAGES_CATALOG, type FormFieldLabels, type FormValidateMessages } from "./form-validate-messages-labels";
