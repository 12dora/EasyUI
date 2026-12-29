import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import type { InlineEditCellLabels } from "./inline-edit-cell-labels";

/** 自定义控件拿到的接线(`renderControl`):受控取值 + 保存。控件放进库的 Field 槽里,库的控件自动接上读屏名与错误。 */
export interface InlineEditCellControl {
  value: string;
  onChange: (next: string) => void;
  /** 保存进行中:控件应置为不可用。 */
  disabled: boolean;
  /** 触发保存(同点「保存」);自定义控件里的 Enter 由宿主决定是否接到这里。 */
  save: () => void;
  /** 建议的控件 testId(`${testId}-input`)。 */
  testId?: string;
}

export interface InlineEditCellProps {
  /** 当前值;空(null / undefined / 空串)时读态显示表格的空值占位(`TableDefaultsProvider` 的 `emptyPlaceholder`,缺省「—」)。 */
  value: string | null | undefined;
  /** 这一格的名称(如「用途」):输入框的读屏名,入口链接读屏名「修改用途」。 */
  label: string;
  /**
   * 保存:resolve 即收起编辑(宿主随后刷新 `value`);reject 则留在编辑态,错误挂在输入框上(红框 + 悬停 / 聚焦浮出,不撑高行)。
   * 收到的是输入框里的原文,去空白等规整由宿主做。
   */
  onSave: (value: string) => Promise<void> | void;
  /** 能否修改(缺省 true);false 时只显示值,没有入口。 */
  editable?: boolean;
  /** 在 `InlineEditScope` 里的键(范围内唯一);缺省自动生成。 */
  editKey?: string;
  /** 保存前校验(如必填):返回错误文案即不保存、留在编辑态。 */
  validate?: (value: string) => string | null | undefined;
  /** 保存失败时的错误文案;缺省 `labels.failed`。 */
  errorText?: (cause: unknown) => string;
  maxLength?: number;
  placeholder?: string;
  /** 读态空值的占位;缺省取 `TableDefaultsProvider`。 */
  emptyText?: ReactNode;
  /** 换掉缺省的文本框(下拉、数字……):控件按 `InlineEditCellControl` 受控。 */
  renderControl?: (control: InlineEditCellControl) => ReactNode;
  /** 文案逐键覆盖;值为空时常传 `{ edit: "补填" }`。缺省 `INLINE_EDIT_CELL_LABEL_CATALOG`。 */
  labels?: Partial<InlineEditCellLabels>;
  locale?: UiLocale;
  /**
   * 根 `testId`;各部分:值 `-value`、入口 `-edit`、输入框 `-input`、保存 `-save`、取消 `-cancel`、
   * 字段 `-field`(错误浮层 `-field-error-tip`)。
   */
  testId?: string;
  className?: string;
}
