"use client";

import { useState } from "react";

import { FieldTextArea } from "../antd/field-adapter-input";
import { ActionRow } from "../primitives/action-row";
import { Button } from "../primitives/button";
import { Dialog } from "../primitives/dialog";
import { Field } from "../primitives/field";
import { InlineNotice } from "../primitives/inline-notice";
import { useNativeFilePicker } from "../primitives/use-native-file-picker";
import type { AiAssistantLabels } from "./ai-labels";
import { acceptOf, DEFAULT_FILE_RULES, fileProblem } from "./file-rules";
import type { AiAssistantSurfaceProps } from "./types";

/** 文件 / 文字的提交:先在本地查类型与大小,失败原因留在入口旁。 */
export function useIntake({ onSubmitFiles, fileRules, labels }: Pick<AiAssistantSurfaceProps, "onSubmitFiles" | "fileRules"> & { labels: AiAssistantLabels }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const rules = { ...DEFAULT_FILE_RULES, ...fileRules };
  const submit = async (files: File[]) => {
    if (busy || files.length === 0 || !onSubmitFiles) return;
    const found = fileProblem(files, rules, labels);
    setProblem(found);
    if (found) return;
    setBusy(true);
    try {
      await onSubmitFiles(files);
    } catch {
      setProblem(labels.submitFailed);
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, submit, accept: acceptOf(rules) };
}

export interface IntakeZoneProps {
  intake: ReturnType<typeof useIntake>;
  /** 有文件拖在列表栏上方。 */
  over: boolean;
  /** 不能识别的原因;有值时两个入口都拦住。 */
  blocked?: string;
  onSubmitFiles?: AiAssistantSurfaceProps["onSubmitFiles"];
  onSubmitText?: AiAssistantSurfaceProps["onSubmitText"];
  /** 单栏时放在列表上方,长列表下也够得着。 */
  above: boolean;
  labels: AiAssistantLabels;
  testId: string;
}

/** 列表栏的入口:拖入 / 选择文件、粘贴文字。 */
export function IntakeZone({ intake, over, blocked, onSubmitFiles, onSubmitText, above, labels, testId }: IntakeZoneProps) {
  const [pasting, setPasting] = useState(false);
  const picker = useNativeFilePicker({ accept: intake.accept, multiple: true, onPicked: (files) => void intake.submit(files) });
  if (!onSubmitFiles && !onSubmitText) return null;
  return (
    <div className={`flex shrink-0 flex-col gap-2 border-hairline p-3 ${above ? "border-b" : "border-t"}`} data-part="ai-intake" data-test-id={testId}>
      {intake.problem ? <InlineNotice tone="error" message={intake.problem} testId={`${testId}-problem`} /> : null}
      <div className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-2 rounded-md border border-dashed px-3 py-3 ${over ? "border-action bg-action-soft" : "border-hairline"}`} data-over={over || undefined}>
        {onSubmitFiles ? (
          <>
            <span className="text-caption text-ink-soft">{labels.drop}</span>
            <input {...picker.inputProps} data-test-id={`${testId}-input`} />
            <Button size="sm" variant="outline" onClick={picker.open} busy={intake.busy} blockedReason={blocked} testId={`${testId}-choose`}>
              {labels.chooseFiles}
            </Button>
          </>
        ) : null}
        {onSubmitText ? (
          <Button size="sm" variant="outline" onClick={() => setPasting(true)} blockedReason={blocked} testId={`${testId}-paste`}>
            {labels.pasteText}
          </Button>
        ) : null}
      </div>
      {onSubmitText ? <PasteDialog open={pasting} onClose={() => setPasting(false)} onSubmit={onSubmitText} labels={labels} testId={`${testId}-dialog`} /> : null}
    </div>
  );
}

function PasteDialog({ open, onClose, onSubmit, labels, testId }: { open: boolean; onClose: () => void; onSubmit: (text: string) => Promise<void>; labels: AiAssistantLabels; testId: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setFailed(false);
    try {
      await onSubmit(text.trim());
      setText("");
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={labels.pasteText}
      busy={busy}
      testId={testId}
      footer={
        <ActionRow align="right">
          <Button variant="ghost" onClick={onClose} aria-disabled={busy || undefined}>
            {labels.cancel}
          </Button>
          <Button variant="primary" onClick={() => void submit()} busy={busy} disabled={!text.trim()} testId={`${testId}-submit`}>
            {labels.recognise}
          </Button>
        </ActionRow>
      }
    >
      <Field label={labels.pasteText} labelPlacement="hidden" error={failed ? labels.submitFailed : undefined}>
        <FieldTextArea value={text} onChange={(event) => setText(event.target.value)} placeholder={labels.pastePlaceholder} autoSize={{ minRows: 8, maxRows: 16 }} testId={`${testId}-text`} />
      </Field>
    </Dialog>
  );
}
