"use client";

/**
 * StepsForm 的步骤面板与换步动效。
 *
 * - 面板 = `<section role="group">`,可及名 = 步骤标题;不是 tabpanel(没有 tab 控制它),也不进 Tab 序列
 *   (`tabIndex=-1`,只作换步后的程序焦点落点)。未激活的面板 `hidden` + `inert`,但一直挂着(值、错误、触碰状态保留)。
 * - 换步动效复用 TabSwitch 的入场类(`.easy-tab-switch-enter-{forward|backward}`,navigation 档,
 *   `--easy-motion-*` 写在面板上);首屏不播,减少动态 / motion="none" 不播,播完摘类。
 */

import { useLayoutEffect, useMemo, useState, type AnimationEvent, type CSSProperties } from "react";

import { motionStyle, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { FormErrorSummary } from "../primitives/form-error-summary";
import { partTestId } from "../primitives/repeatable-rows-row";
import { useServerErrors } from "./form-field-server-errors";
import { Form } from "./form-store";
import type { StepsFormLabels } from "./steps-form-labels";
import type { StepEntry, StepSummary } from "./steps-form-model";
import type { StepsFormStepProps, StepsFormValues } from "./steps-form-types";

type Step = StepsFormStepProps<StepsFormValues>;
type Direction = "forward" | "backward";

interface StepEnter {
  readonly key: string;
  readonly direction: Direction;
}

export interface StepMotion {
  readonly enter: StepEnter | null;
  readonly spec: MotionSpec | null;
}

/** 换步时记下入场方向(渲染期同步,同 TabSwitch);首屏为 null。 */
export function useStepMotion(activeIndex: number, activeKey: string, motion: MotionProp | undefined): StepMotion {
  const spec = useMotion("navigation", motion);
  const [previous, setPrevious] = useState(activeIndex);
  const [enter, setEnter] = useState<StepEnter | null>(null);
  if (previous !== activeIndex) {
    setPrevious(activeIndex);
    setEnter({ key: activeKey, direction: activeIndex > previous ? "forward" : "backward" });
  }
  return useMemo(() => ({ enter, spec }), [enter, spec]);
}

interface PanelEnter {
  readonly className: string | undefined;
  readonly style: CSSProperties | undefined;
  readonly onAnimationEnd: ((event: AnimationEvent<HTMLElement>) => void) | undefined;
}

function usePanelEnter(motion: StepMotion, stepKey: string, active: boolean): PanelEnter {
  const [ended, setEnded] = useState<StepEnter | null>(null);
  const enter = motion.enter;
  if (!active || !motion.spec || !enter || enter.key !== stepKey || ended === enter) {
    return { className: undefined, style: undefined, onAnimationEnd: undefined };
  }
  return {
    className: `easy-tab-switch-enter-${enter.direction}`,
    style: motionStyle(motion.spec),
    onAnimationEnd: (event) => {
      if (event.target === event.currentTarget) setEnded(enter);
    },
  };
}

export interface StepPanelProps {
  step: Step;
  active: boolean;
  formId: string;
  motion: StepMotion;
  summary: StepSummary | undefined;
  labels: StepsFormLabels;
  register: (key: string, entry: StepEntry) => () => void;
  onFinish: (values: StepsFormValues) => void;
  onFailed: () => void;
  onFieldsChange: () => void;
  onValuesChange: () => void;
  testId?: string;
}

/** 一步 = 一个 antd Form + 本步错误汇总。 */
function StepPanelForm({ step, formId, summary, labels, register, onFinish, onFailed, onFieldsChange, onValuesChange, testId }: StepPanelProps) {
  const [form] = Form.useForm<StepsFormValues>();
  // 聚焦交给本步错误汇总(提交失败与服务端报错同一处):不让 useServerErrors 再抢焦点。
  const serverErrors = useServerErrors(form, { focus: false });
  useLayoutEffect(() => register(step.name, { form, serverErrors }), [register, step.name, form, serverErrors]);
  return (
    <>
      <FormErrorSummary
        title={labels.errorSummaryTitle}
        errors={summary?.items ?? []}
        focusKey={summary?.attempt}
        headingLevel={3}
        testId={partTestId(testId, "errors")}
      />
      <Form<StepsFormValues>
        form={form}
        name={formId}
        initialValues={step.initialValues}
        onFinish={onFinish}
        onFinishFailed={onFailed}
        onFieldsChange={onFieldsChange}
        onValuesChange={onValuesChange}
        data-test-id={partTestId(testId, "form")}
        className="ui-stack"
      >
        {step.children}
      </Form>
    </>
  );
}

export function StepPanel(props: StepPanelProps) {
  const { step, active, formId, motion, testId } = props;
  const titleId = `${formId}-title`;
  const enter = usePanelEnter(motion, step.name, active);
  return (
    <section
      role="group"
      aria-labelledby={titleId}
      tabIndex={-1}
      hidden={!active}
      data-part="steps-form-step"
      data-step={step.name}
      data-state={active ? "active" : "inactive"}
      data-test-id={testId}
      className={["flex flex-col gap-4 outline-none", enter.className].filter(Boolean).join(" ")}
      style={enter.style}
      onAnimationEnd={enter.onAnimationEnd}
      {...(active ? {} : { inert: true as const })}
    >
      {/* 可及名 = 步骤标题(标题在步骤条里已可见,这里只给 aria-labelledby 引用)。 */}
      <span id={titleId} hidden>
        {step.title}
      </span>
      <StepPanelForm {...props} />
    </section>
  );
}
