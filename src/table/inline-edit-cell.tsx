"use client";

import type { ReactNode } from "react";

import { Button } from "../primitives/button";
import { Field, Input } from "../primitives/field";
import { DEFAULT_TABLE_DEFAULTS, useTableDefaults } from "../table-defaults";
import { useInlineEditCellModel, type InlineEditCellModel } from "./inline-edit-cell-model";
import type { InlineEditCellControl, InlineEditCellProps } from "./inline-edit-cell-types";

export type { InlineEditCellControl, InlineEditCellProps } from "./inline-edit-cell-types";

/** 读态:值可折行,入口贴首行(baseline);编辑态:输入框与两个链接垂直居中,同一高度(24px,与 xs 链接同高,行不跳)。 */
const ROOT_CLASS = { view: "flex min-w-0 items-baseline gap-3", edit: "flex min-w-0 items-center gap-2" } as const;

function partId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

function rootClass(state: keyof typeof ROOT_CLASS, className: string | undefined): string {
  return className ? `${ROOT_CLASS[state]} ${className}` : ROOT_CLASS[state];
}

function EmptyValue({ text }: { text: ReactNode }) {
  const defaults = useTableDefaults();
  return (
    <span data-part="cell-empty" className="text-ink-faint">
      {text ?? defaults.emptyPlaceholder ?? DEFAULT_TABLE_DEFAULTS.emptyPlaceholder}
    </span>
  );
}

interface PartProps {
  props: InlineEditCellProps;
  model: InlineEditCellModel;
}

function ViewMode({ props, model }: PartProps) {
  const { labels, original } = model;
  return (
    <div data-part="inline-edit-cell" data-state="view" className={rootClass("view", props.className)} data-test-id={props.testId}>
      <span data-part="inline-edit-cell-value" className="min-w-0 flex-1 break-words" data-test-id={partId(props.testId, "value")}>
        {original ? original : <EmptyValue text={props.emptyText} />}
      </span>
      {model.editable ? (
        <Button
          ref={model.editRef}
          inline
          variant="link"
          size="xs"
          className="shrink-0"
          aria-label={labels.editName(labels.edit, props.label)}
          blockedReason={model.blocked ? labels.finishEditing : undefined}
          onClick={model.open}
          testId={partId(props.testId, "edit")}
        >
          {labels.edit}
        </Button>
      ) : null}
    </div>
  );
}

function EditControl({ props, model }: PartProps) {
  const testId = partId(props.testId, "input");
  if (props.renderControl) {
    const control: InlineEditCellControl = { value: model.draft, onChange: model.change, disabled: model.saving, save: model.save, testId };
    return <>{props.renderControl(control)}</>;
  }
  return (
    <Input
      value={model.draft}
      onChange={(event) => model.change(event.target.value)}
      onKeyDown={model.onKeyDown}
      disabled={model.saving}
      maxLength={props.maxLength}
      placeholder={props.placeholder}
      testId={testId}
    />
  );
}

function EditMode({ props, model }: PartProps) {
  const { labels } = model;
  return (
    <div data-part="inline-edit-cell" data-state="edit" className={rootClass("edit", props.className)} data-test-id={props.testId}>
      <div ref={model.slotRef} className="min-w-0 flex-1">
        <Field label={props.label} labelPlacement="hidden" errorDisplay="tooltip" error={model.error} size="sm" locale={props.locale} testId={partId(props.testId, "field")}>
          <EditControl props={props} model={model} />
        </Field>
      </div>
      <span data-part="inline-edit-cell-actions" className="inline-flex shrink-0 items-center gap-3">
        <Button inline variant="link" size="xs" className="font-medium" busy={model.saving} onClick={model.save} testId={partId(props.testId, "save")}>
          {labels.save}
        </Button>
        <Button inline variant="link" size="xs" aria-disabled={model.saving || undefined} onClick={model.cancel} testId={partId(props.testId, "cancel")}>
          {labels.cancel}
        </Button>
      </span>
    </div>
  );
}

/**
 * 只读表格里一格的就地编辑(入口 `@easy-enterprise/ui/table/inline-edit-cell`,不在 `./table` 里,不用的宿主不为它付体积):
 * 读态是值 + 行尾「修改」链接;点它在**同一位置**换成紧凑输入框(24px,铺满格宽),「修改」原位换成「保存」「取消」两个链接 ——
 * 不弹表单、不另起一行,行高不跳。
 * - 打开即聚焦并全选;Enter 保存(输入法上屏的回车不算),Esc 只取消这一格(库的 Esc 层栈:不关外层对话框 / 侧滑);失焦不保存。
 * - `onSave` 进行中:输入框不可用、「保存」转圈,Esc 不取消,重复的 Enter / 点击不再提交;失败留在编辑态,错误挂在输入框上
 *   (红框,悬停 / 聚焦浮出;读屏经 aria-describedby),每次失败焦点回到输入框,改动即消。
 * - 改过(与打开时的值比)未保存时登记给外壳的未保存守卫(站内跳转先问)。
 * - 放进 `InlineEditScope` 时同一范围同一时间只有一格在编辑:别的格的入口受阻(点了提示先保存或取消);保存中锁住范围;
 *   编辑中被改成 `editable={false}` 或卸载即让出范围。不在范围里时各格独立。
 * 宽度由所在单元格决定,组件不设最小宽;列宽请留够「输入框 + 保存 取消」。
 */
export function InlineEditCell(props: InlineEditCellProps) {
  const model = useInlineEditCellModel(props);
  return model.editing ? <EditMode props={props} model={model} /> : <ViewMode props={props} model={model} />;
}
