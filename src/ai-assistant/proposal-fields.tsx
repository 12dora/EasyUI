"use client";

import type { ReactNode } from "react";

import { Field } from "../primitives/field";
import { FormGrid, FormGridItem } from "../primitives/form-grid";
import { HoverCard } from "../primitives/hover-card";
import type { AiAssistantLabels } from "./ai-labels";
import { displayValue, isEmptyValue, issueAt, matchView, sameShown } from "./ai-model";
import { FieldControl } from "./field-control";
import { IssueText } from "./issue-text";
import { ProposalTable } from "./proposal-table";
import type { AiCellValue, AiField, AiProposal, AiRenderEntity } from "./types";
import type { ProposalDraft } from "./use-proposal-draft";

export interface ProposalFieldsProps {
  proposal: AiProposal;
  draft: ProposalDraft;
  onFocusPath: (path: string) => void;
  renderEntity?: AiRenderEntity;
  labels: AiAssistantLabels;
  testId?: string;
}

export function ProposalFields(props: ProposalFieldsProps) {
  const { draft, testId } = props;
  if (draft.fields.length === 0) return null;
  return (
    <FormGrid testId={testId ? `${testId}-fields` : undefined}>
      {draft.fields.map((field) =>
        field.kind === "table" ? (
          <FormGridItem key={field.key}>
            <ProposalTable
              field={field}
              draft={draft}
              onFocusPath={props.onFocusPath}
              renderEntity={props.renderEntity}
              labels={props.labels}
              testId={testId ? `${testId}-${field.key}` : undefined}
            />
          </FormGridItem>
        ) : (
          <SingleField key={field.key} {...props} field={field} />
        ),
      )}
    </FormGrid>
  );
}

function spanOf(field: AiField): 1 | 2 | "full" {
  if (field.kind === "textarea") return "full";
  return field.wide ? 2 : 1;
}

/** 与现有记录不同的值要写出来;相同或没有现有值不写。 */
function existingHint(field: AiField, value: ProposalDraft["values"][string], labels: AiAssistantLabels): string | undefined {
  if (isEmptyValue(field.existing) || sameShown(field, field.existing, value)) return undefined;
  return labels.existing(displayValue(field, field.existing, labels));
}

function SingleField({ proposal, draft, field, onFocusPath, renderEntity, labels, testId }: ProposalFieldsProps & { field: AiField }) {
  const value = draft.values[field.key];
  const original = draft.changed.has(field.key) ? labels.original(displayValue(field, draft.originals[field.key], labels)) : undefined;
  // 候选未选时由候选清单上方那一句提示,字段这里不再报一遍。
  const pending = proposal.matches?.some((match) => match.field === field.key && matchView(match, value).state === "ambiguous");
  const error = pending ? undefined : issueAt(draft.issues, field.key, "error");
  const warning = issueAt(draft.issues, field.key, "warning");
  return (
    <Field
      label={original ? <ChangedLabel label={field.label} original={original} changed={labels.changed} /> : field.label}
      required={field.required && !field.readOnly}
      span={spanOf(field)}
      error={error ? <IssueText issue={error} /> : undefined}
      warning={warning ? <IssueText issue={warning} /> : undefined}
      hint={existingHint(field, value, labels)}
    >
      {/* `contents`:不占盒,只接住焦点(含宿主选择器)与悬停提示。 */}
      <div className="contents" data-ai-path={field.key} title={original} onFocusCapture={() => onFocusPath(field.key)}>
        <FieldControl
          field={field}
          value={value as AiCellValue | undefined}
          onChange={(next) => draft.setValue(field.key, next)}
          renderEntity={renderEntity}
          labels={labels}
          testId={testId ? `${testId}-${field.key}` : undefined}
        />
      </div>
    </Field>
  );
}

/** 本人改过的字段:标签后标「已修改」,悬停显示识别值。 */
function ChangedLabel({ label, original, changed }: { label: string; original: string; changed: string }): ReactNode {
  return (
    <>
      {label}
      <HoverCard content={original}>
        <span data-part="ai-changed" className="ml-1.5 text-caption font-normal text-action">
          {changed}
        </span>
      </HoverCard>
      <span className="easy-visually-hidden">{original}</span>
    </>
  );
}
