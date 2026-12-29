"use client";

/**
 * 分步表单(API 参考 ProComponents StepsForm):每步一个 antd Form,各步值在最后提交时合并。
 *
 *   <StepsForm onFinish={async (values, { setErrors }) => {
 *     const result = await api.create(values);
 *     if (result.fieldErrors) { setErrors(result.fieldErrors); return false; }
 *   }}>
 *     <StepsForm.Step name="base" title="基本信息"><FormField name="title" …/></StepsForm.Step>
 *     <StepsForm.Step name="contact" title="联系人" onFinish={checkContact}>…</StepsForm.Step>
 *   </StepsForm>
 *
 * - 「下一步」= 校验本步并调用本步 `onFinish`(返回 false 停在本步);「提交」= 最后一步同样处理后,
 *   以合并值调用 StepsForm `onFinish`。进行中底栏按钮 busy、上一步禁用。
 * - 当前步可受控(`current` + `onCurrentChange`);上一步不校验。
 * - 所有步骤一开始就挂上(未到达的隐藏 + inert);最后「提交」再校验全部步骤,值按步骤顺序深合并。
 * - 服务端报错 `setErrors` 按字段所属步骤回填,跳到最靠前的出错步骤;每步顶部有本步错误汇总。
 * - 换步后焦点落到新步骤(有错误汇总则落到汇总标题),见 steps-form-focus。
 * - 任一步有改动即登记未保存守卫(`useFormGuard`),最终提交成功后解除(提交期间又改过则保留)。
 * - 头部:宽版用库 Stepper,紧凑版式(手机 / 窄工作区)换成一行步序 + 标题;换步动效复用 TabSwitch 入场类(navigation 档)。
 */

import { Children, isValidElement, useCallback, useId, useRef, type ReactElement, type ReactNode } from "react";

import { partTestId } from "../primitives/repeatable-rows-row";
import { useCompactLayout } from "../primitives/use-compact-layout";
import { useFormGuard } from "../primitives/use-form-guard";
import { useDefaultLabels } from "../use-default-labels";
import { useStepChangeFocus } from "./steps-form-focus";
import { STEPS_FORM_LABEL_CATALOG } from "./steps-form-labels";
import { useStepsFormController, type StepEntry } from "./steps-form-model";
import { StepPanel, useStepMotion } from "./steps-form-panel";
import { StepsFormFooter, StepsFormHeader } from "./steps-form-parts";
import type { StepsFormProps, StepsFormStepProps, StepsFormValues } from "./steps-form-types";

export type { StepsFormLabels } from "./steps-form-labels";
export type { StepsFormFinishResult, StepsFormHelpers, StepsFormProps, StepsFormStepProps, StepsFormValues } from "./steps-form-types";

/** 声明一步;只在 `StepsForm` 里使用,自身不渲染(由 StepsForm 读取 props 渲染本步 Form)。 */
function StepsFormStep<V extends object = StepsFormValues>(props: StepsFormStepProps<V>): ReactNode {
  void props;
  return null;
}

function collectSteps(children: ReactNode): StepsFormStepProps<StepsFormValues>[] {
  return Children.toArray(children)
    .filter((child): child is ReactElement<StepsFormStepProps<StepsFormValues>> => isValidElement(child) && child.type === StepsFormStep)
    .map((child) => child.props);
}

function useRegister(registry: Map<string, StepEntry>) {
  return useCallback(
    (key: string, entry: StepEntry) => {
      registry.set(key, entry);
      return () => {
        if (registry.get(key) === entry) registry.delete(key);
      };
    },
    [registry],
  );
}

function StepsFormRoot<T extends object = StepsFormValues>(props: StepsFormProps<T>) {
  const { children, orientation, footerPlacement, footerSticky, leave, motion, labels, locale, className, testId } = props;
  const l = useDefaultLabels(STEPS_FORM_LABEL_CATALOG, labels, locale);
  const steps = collectSteps(children);
  const controller = useStepsFormController<T>({ ...props, steps });
  const compact = useCompactLayout();
  // 进行中也算有改动(离开会丢掉正在提交的内容);提交按钮的 busy 由 Button 自己拦。
  useFormGuard({ dirty: controller.dirty || controller.busy, leave });
  // 字段 / 表单 id 前缀:去掉 useId 里的标点,保证 `<form id>` 与按钮 `form` 属性、getElementById 都干净。
  const idBase = `steps-form-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const formIdOf = (key: string) => `${idBase}-${key}`;
  const register = useRegister(controller.registry);
  const rootRef = useRef<HTMLDivElement>(null);
  const activeStep = steps[controller.active];
  const stepMotion = useStepMotion(controller.active, activeStep?.name ?? "", motion);
  useStepChangeFocus(rootRef, activeStep?.name ?? "");
  if (!activeStep) return null;

  return (
    <div ref={rootRef} data-part="steps-form" data-test-id={testId} data-current={activeStep.name} className={["flex flex-col gap-4", className].filter(Boolean).join(" ")}>
      <StepsFormHeader
        steps={steps}
        active={controller.active}
        compact={compact}
        orientation={orientation}
        summaries={controller.summaries}
        labels={l}
        testId={testId}
      />
      {steps.map((step, index) => (
        <StepPanel
          key={step.name}
          step={step}
          active={index === controller.active}
          formId={formIdOf(step.name)}
          motion={stepMotion}
          summary={controller.summaries[step.name]}
          labels={l}
          register={register}
          onFinish={(values) => void controller.finishStep(index, values)}
          onFailed={() => controller.failStep(step.name)}
          onFieldsChange={() => controller.fieldsChanged(step.name)}
          onValuesChange={controller.markDirty}
          testId={partTestId(testId, `step-${step.name}`)}
        />
      ))}
      <StepsFormFooter
        active={controller.active}
        total={steps.length}
        formId={formIdOf(activeStep.name)}
        busy={controller.busy}
        placement={footerPlacement}
        sticky={footerSticky}
        labels={l}
        onPrev={() => controller.goTo(controller.active - 1)}
        testId={testId}
      />
    </div>
  );
}

/** 分步表单;步骤用 `StepsForm.Step` 声明。 */
export const StepsForm = Object.assign(StepsFormRoot, { Step: StepsFormStep });
