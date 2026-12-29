"use client";

import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import type { MotionProp } from "../motion-policy";
import type { UiLocale } from "../label-locale";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { Field, Input } from "./field";
import type { SavedFilterBarLabels } from "./saved-filters-labels";

export interface SavedFilterNameRequest {
  mode: "save" | "rename";
  /** 初始名称(重命名 = 原名,保存 = `defaultSaveName`)。 */
  initial: string;
  /** 重命名时被改的条目 id,查重时排除它自己。 */
  id?: string;
}

export interface SavedFilterNameDialogProps {
  request: SavedFilterNameRequest | null;
  /** 名称上限(输入框 maxLength;预填名称超长时按它截断)。 */
  maxLength: number;
  /** 已有名称,用于查重。 */
  existing: readonly { id: string; label: string }[];
  onSubmit: (label: string) => void;
  onClose: () => void;
  labels: SavedFilterBarLabels;
  locale?: UiLocale;
  motion?: MotionProp;
  testId?: string;
}

function validate(name: string, request: SavedFilterNameRequest, existing: SavedFilterNameDialogProps["existing"], labels: SavedFilterBarLabels): string | null {
  if (!name) return labels.nameRequired;
  if (existing.some((item) => item.id !== request.id && item.label === name)) return labels.nameDuplicate;
  return null;
}

function NameForm({ request, existing, onSubmit, labels, maxLength, formId, inputRef, testId }: Omit<SavedFilterNameDialogProps, "request" | "onClose"> & { request: SavedFilterNameRequest; formId: string; inputRef: RefObject<HTMLInputElement | null> }) {
  const [value, setValue] = useState(() => request.initial.slice(0, maxLength));
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = value.trim();
    const problem = validate(name, request, existing, labels);
    if (problem) setError(problem);
    else onSubmit(name);
  };
  return (
    <form id={formId} onSubmit={submit} noValidate>
      <Field label={labels.nameField} required error={error}>
        <Input
          ref={inputRef}
          value={value}
          maxLength={maxLength}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          testId={testId ? `${testId}-name` : undefined}
        />
      </Field>
    </form>
  );
}

/** 保存 / 重命名共用的命名框:回车或「保存」提交;空名与重名就地报错,不关框。 */
export function SavedFilterNameDialog(props: SavedFilterNameDialogProps) {
  const { request, onClose, labels, locale, motion, testId } = props;
  const formId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} testId={testId ? `${testId}-cancel` : undefined}>
        {labels.cancel}
      </Button>
      <Button type="submit" variant="primary" form={formId} testId={testId ? `${testId}-submit` : undefined}>
        {labels.confirm}
      </Button>
    </>
  );
  return (
    <Dialog open={request !== null} onClose={onClose} title={request?.mode === "rename" ? labels.rename : labels.save} size="sm" footer={footer} initialFocusRef={inputRef} locale={locale} motion={motion} testId={testId}>
      {/* 每次打开按 key 重建表单:初值与报错不串到下一次。 */}
      {request ? <NameForm key={`${request.mode}:${request.id ?? ""}:${request.initial}`} {...props} request={request} formId={formId} inputRef={inputRef} /> : null}
    </Dialog>
  );
}
