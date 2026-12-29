"use client";

/**
 * 手机卡片形态的逐行编辑面板(SlideOver):打开的行的全部编辑器在这里,标签照常显示。
 *
 * - 行模式:「保存」只校验这一行,通过才关;「取消」/ Esc / 遮罩写回打开时的值。
 * - 逐格模式:改动即写进表单;「完成」校验这一行再关,Esc / 遮罩直接关(错误留到提交时再看)。
 * - 面板里只放各格的落位:编辑器(整张表只挂一份)搬进来,标签照常显示;关闭后搬回停放区,字段不重挂。
 *   退场动画期间沿用上一次的行,内容不会先空掉。
 */

import { useId, useState, type ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { Button } from "../primitives/button";
import { FieldLabel } from "../primitives/field-label";
import { SlideOver } from "../primitives/slide-over";
import { useEditableContext } from "./editable-table-cells";
import { EditorSlot } from "./editable-table-slots";
import { cellAnchor } from "./editable-table-model";
import type { EditableColumn, EditableRow } from "./editable-table-types";

export interface EditableSheetProps<T extends object> {
  columns: ReadonlyArray<EditableColumn<T>>;
  motion: MotionProp | undefined;
}

/** 退场动画期间仍显示上一次打开的行。 */
function useLastRow(row: EditableRow | null): EditableRow | null {
  const [last, setLast] = useState(row);
  if (row && row !== last) setLast(row);
  return row ?? last;
}

function SheetFooter() {
  const { labels, mode, state, testId } = useEditableContext();
  if (mode === "cell") {
    return (
      <Button variant="primary" busy={state.saving} onClick={() => void state.save()} testId={`${testId}-sheet-done`}>
        {labels.done}
      </Button>
    );
  }
  return (
    <>
      <Button variant="outline" onClick={state.cancel} testId={`${testId}-sheet-cancel`}>
        {labels.cancel}
      </Button>
      <Button variant="primary" busy={state.saving} onClick={() => void state.save()} testId={`${testId}-sheet-save`}>
        {labels.save}
      </Button>
    </>
  );
}

/**
 * 显示格(`cell: "display"`)没有 `FormField` 标签,面板里也没有表头:用列标题补一行字段标签(同 Field top 版式:
 * 24px 标签行、`--ui-field-gap` 间距、`FieldLabel` 字样),整格以它为组名。
 */
function DisplayField({ title, slot }: { title: ReactNode; slot: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex min-w-0 flex-col gap-[var(--ui-field-gap,8px)]" data-part="field">
      <div id={id} className="flex h-6 min-w-0 items-center" data-part="field-label">
        <FieldLabel>{title}</FieldLabel>
      </div>
      {slot}
    </div>
  );
}

export function EditableSheet<T extends object>({ columns, motion }: EditableSheetProps<T>) {
  const { labels, state, testId, slots } = useEditableContext();
  const row = useLastRow(state.openRow);
  return (
    <SlideOver
      open={state.openRow !== null}
      onClose={state.cancel}
      title={row ? labels.editTitle(row.index + 1) : undefined}
      footer={<SheetFooter />}
      size="md"
      motion={motion}
      testId={`${testId}-sheet`}
    >
      {row ? (
        <div className="flex flex-col gap-3">
          {columns.map((column) =>
            column.editor ? (
              <div key={column.key} data-editable-cell={cellAnchor(row.key, column.key)} data-test-id={`${testId}-sheet-cell-${column.key}`}>
                {column.cell === "display" ? <DisplayField title={column.title} slot={<EditorSlot slots={slots} id={cellAnchor(row.key, column.key)} />} /> : <EditorSlot slots={slots} id={cellAnchor(row.key, column.key)} />}
              </div>
            ) : null,
          )}
        </div>
      ) : null}
    </SlideOver>
  );
}
