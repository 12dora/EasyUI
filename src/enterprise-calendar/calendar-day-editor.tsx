"use client";

import { useState, type FormEvent } from "react";
import { resolveUiLocale } from "../label-locale";
import { ActionRow } from "../primitives/action-row";
import { Button } from "../primitives/button";
import { Field, Input } from "../primitives/field";
import { FormLayout } from "../primitives/form-layout";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./calendar-labels";
import { dayActions, dayCell } from "./calendar-model";
import type { CompanyCalendarDayEditorProps, EnterpriseCalendarLabels } from "./types";

/** 说明最长 20 个字。 */
export const CALENDAR_NOTE_MAX = 20;

/**
 * 调整一天(放进 `CompanyCalendarYear` 的 `renderDayPopover`):写明现状,可选说明,只给与现状相反的一项
 * (现在上班给「设为休息」,现在休息 / 放假给「设为上班」),手工指定过的另有「恢复自动」。纯界面,不取数:
 * 保存与恢复交给宿主回调;失败时宿主提示原因、浮层留着可重试(`busy` 期间按钮不可再点)。
 * 收起(Esc / 点外面)归承载它的浮层:放进 `CompanyCalendarYear` 的 `renderDayPopover` 时由 `AnchoredPopover` 走全库 Esc 层栈(组字中让出),
 * 编辑器自己不监听 Esc(否则会绕过输入法保护);单独使用时由宿主自己接 Esc。宿主在 `onSet` / `onRestore` 后自行关闭浮层。
 */
export function CompanyCalendarDayEditor({
  day,
  busy = false,
  onSet,
  onRestore,
  restWeekdays,
  national,
  labels: labelsProp,
  locale: localeProp,
  testId,
}: CompanyCalendarDayEditorProps) {
  const locale = resolveUiLocale(localeProp, useUiLocale());
  const labels = useDefaultLabels(ENTERPRISE_CALENDAR_LABEL_CATALOG, labelsProp, locale);
  const [note, setNote] = useState("");
  const cell = dayCell(day, { restWeekdays: restWeekdays ?? [], national: national ?? undefined, labels });
  const actions = dayActions(day);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    onSet(day.date, actions.set, note.trim().slice(0, CALENDAR_NOTE_MAX) || null);
  };
  return (
    <form onSubmit={submit} data-part="calendar-editor" data-test-id={testId}>
      <FormLayout gap="sm">
        <EditorSummary day={day} cell={cell} labels={labels} testId={testId} />
        <Field label={labels.editor.note}>
          <Input
            value={note}
            maxLength={CALENDAR_NOTE_MAX}
            placeholder={labels.editor.notePlaceholder}
            onChange={(event) => setNote(event.target.value)}
            testId={subTestId(testId, "note")}
          />
        </Field>
      </FormLayout>
      <ActionRow
        align="right"
        left={
          actions.restore ? (
            <Button variant="link" size="sm" disabled={busy} onClick={() => onRestore(day.date)} testId={subTestId(testId, "restore")}>
              {labels.editor.restore}
            </Button>
          ) : undefined
        }
      >
        <Button type="submit" variant="primary" size="sm" busy={busy} testId={subTestId(testId, "set")}>
          {actions.set === "holiday" ? labels.editor.setRest : labels.editor.setWork}
        </Button>
      </ActionRow>
    </form>
  );
}

const subTestId = (testId: string | undefined, part: string) => (testId ? `${testId}-${part}` : undefined);

interface EditorSummaryProps {
  day: CompanyCalendarDayEditorProps["day"];
  cell: ReturnType<typeof dayCell>;
  labels: EnterpriseCalendarLabels;
  testId: string | undefined;
}

/** 浮层上半部:日期、现状、国家放假提示与(手工指定过的)手工之前的自动结果。 */
function EditorSummary({ day, cell, labels, testId }: EditorSummaryProps) {
  const detail = [cell.name, cell.stateLabel, cell.sourceNote].filter(Boolean).join(" · ");
  const autoState = day.autoKind ? [labels.kinds[day.autoKind], day.autoName].filter(Boolean).join(" · ") : null;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-body font-semibold text-ink">{cell.dateLabel}</span>
      <span className="text-caption text-ink-soft" data-test-id={subTestId(testId, "state")}>
        {detail}
      </span>
      {cell.nationalText ? (
        <span className="text-caption text-ink-soft" data-test-id={subTestId(testId, "national")}>
          {cell.nationalText}
        </span>
      ) : null}
      {cell.manual && autoState ? (
        <span className="text-caption text-ink-soft" data-test-id={subTestId(testId, "auto")}>
          {labels.editor.auto(autoState)}
        </span>
      ) : null}
    </div>
  );
}
