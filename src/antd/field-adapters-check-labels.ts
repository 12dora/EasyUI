/** FieldCheckboxGroup / FieldFilePicker 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface FieldCheckboxGroupLabels {
  /** 选项组的读屏名(没有 Field 标签、也没给 `aria-label` / `aria-labelledby` 时)。 */
  group: string;
}

export const FIELD_CHECKBOX_GROUP_LABEL_CATALOG: BilingualLabels<FieldCheckboxGroupLabels> = {
  name: "fieldCheckboxGroup",
  "zh-CN": { group: "选项" },
  en: { group: "Options" },
};

export interface FieldFilePickerLabels {
  /** 未选文件时的按钮文字。 */
  pick: string;
  /** 已选文件后的按钮文字。 */
  repick: string;
  /** 移除已选文件(`clearable`)。 */
  clear: string;
  /** 超过 `maxBytes`;参数是格式化后的上限,如「20 MB」。 */
  tooLarge: (maxText: string) => string;
  /** 不符合 `accept`。 */
  typeNotAllowed: string;
  /** 0 字节的文件。 */
  emptyFile: string;
}

export const FIELD_FILE_PICKER_LABEL_CATALOG: BilingualLabels<FieldFilePickerLabels> = {
  name: "fieldFilePicker",
  "zh-CN": {
    pick: "选择文件",
    repick: "重新选择",
    clear: "清除",
    tooLarge: (maxText) => `文件不能超过 ${maxText}`,
    typeNotAllowed: "不支持该文件类型",
    emptyFile: "不能选择空文件",
  },
  en: {
    pick: "Choose file",
    repick: "Choose another",
    clear: "Clear",
    tooLarge: (maxText) => `File must be ${maxText} or smaller`,
    typeNotAllowed: "File type not supported",
    emptyFile: "Empty files cannot be selected",
  },
};
