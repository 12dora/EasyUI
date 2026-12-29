"use client";

import { Button } from "../primitives/button";
import { FormFooter, type FormFooterPlacement } from "../primitives/form-footer";
import { partTestId } from "../primitives/repeatable-rows-row";
import { Stepper, type StepItem } from "../primitives/stepper";
import type { StepsFormLabels } from "./steps-form-labels";
import type { StepSummary } from "./steps-form-model";
import type { StepsFormStepProps, StepsFormValues } from "./steps-form-types";

type Step = StepsFormStepProps<StepsFormValues>;

interface HeaderProps {
  steps: ReadonlyArray<Step>;
  active: number;
  compact: boolean;
  orientation?: "horizontal" | "vertical";
  summaries: Readonly<Record<string, StepSummary>>;
  labels: StepsFormLabels;
  testId?: string;
}

const hasErrors = (summary: StepSummary | undefined) => (summary?.items.length ?? 0) > 0;

/** 宽版:库 Stepper(出错的步骤标 error);紧凑:一行「第 n 步,共 m 步」+ 当前步标题,其余步骤有错时补一行提示。 */
export function StepsFormHeader({ steps, active, compact, orientation = "horizontal", summaries, labels, testId }: HeaderProps) {
  if (compact) {
    const others = steps.filter((step, index) => index !== active && hasErrors(summaries[step.name])).length;
    return (
      <div data-part="steps-form-compact-header" data-test-id={partTestId(testId, "header")} className="flex flex-col gap-0.5">
        <span className="text-caption text-ink-soft">{labels.stepOf(active + 1, steps.length)}</span>
        <span className="text-body font-medium text-ink">{steps[active]?.title}</span>
        {others > 0 && (
          <span data-part="other-step-errors" data-test-id={partTestId(testId, "other-errors")} className="text-caption text-[rgb(var(--signal-ink))]">
            {labels.otherStepErrors(others)}
          </span>
        )}
      </div>
    );
  }
  const items: StepItem[] = steps.map((step) => ({
    key: step.name,
    title: step.title,
    description: step.description,
    state: hasErrors(summaries[step.name]) ? "error" : undefined,
  }));
  return <Stepper steps={items} current={active} orientation={orientation} testId={partTestId(testId, "header")} />;
}

interface FooterProps {
  active: number;
  total: number;
  formId: string;
  busy: boolean;
  placement?: FormFooterPlacement;
  sticky?: boolean;
  labels: StepsFormLabels;
  onPrev: () => void;
  testId?: string;
}

/** 上一步 / 下一步 / 提交;后两者是本步 `<form>` 的提交按钮(`form` 属性关联),回车隐式提交同样走校验。 */
export function StepsFormFooter({ active, total, formId, busy, placement = "page", sticky = true, labels, onPrev, testId }: FooterProps) {
  const last = active === total - 1;
  return (
    <FormFooter placement={placement} sticky={sticky} testId={partTestId(testId, "footer")}>
      {active > 0 && (
        <Button type="button" variant="ghost" disabled={busy} onClick={onPrev} testId={partTestId(testId, "prev")}>
          {labels.prev}
        </Button>
      )}
      <Button type="submit" form={formId} variant="primary" busy={busy} testId={partTestId(testId, last ? "submit" : "next")}>
        {last ? labels.submit : labels.next}
      </Button>
    </FormFooter>
  );
}
