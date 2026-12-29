"use client";

/**
 * StepsForm 的状态与流程(无 DOM):当前步、busy、草稿标记、每步错误汇总、服务端报错按字段分派到步骤。
 *
 * - 每步一个 antd Form;所有步骤的面板一开始就挂上(未到达的隐藏 + inert),各步 Form 挂上时登记到这里。
 *   所以不论从哪一步开始(`defaultCurrent` / 受控 `current`),字段 → 步骤的映射都完整:
 *   直接取各步 `getFieldsError()` 的已登记路径,不需宿主另配。
 * - 最后「提交」先校验其余所有步骤(宿主自己跳过的步骤也拦得住),再以各步整份值的深合并调用 `onFinish`。
 * - 服务端报错:按步骤顺序依次交给各步 `useServerErrors`,前一步认不出的再交给下一步;
 *   最靠前的出错步骤即跳转目标。焦点由换步焦点(steps-form-focus)与本步错误汇总负责。
 */

import type { FormInstance } from "antd";
import { useRef, useState } from "react";

import type { FormErrorSummaryItem } from "../primitives/form-error-summary";
import { formErrorSummaryItems } from "./form-field-failure";
import type { ServerErrorsController, ServerErrorsResult, ServerFieldError, ServerFieldErrors } from "./form-field-server-errors";
import type { StepsFormHelpers, StepsFormProps, StepsFormStepProps, StepsFormValues } from "./steps-form-types";
import { mergeStepValues } from "./steps-form-values";

export interface StepEntry {
  form: FormInstance;
  serverErrors: ServerErrorsController;
}

export interface StepSummary {
  items: FormErrorSummaryItem[];
  /** 每次提交失败 / 服务端回填 +1:FormErrorSummary 据此重新聚焦标题。 */
  attempt: number;
}

type StepList = ReadonlyArray<StepsFormStepProps<StepsFormValues>>;
type Summaries = Readonly<Record<string, StepSummary>>;

function errorCount(errors: ServerFieldErrors): number {
  return Array.isArray(errors) ? errors.length : Object.keys(errors).length;
}

function asList(errors: ServerFieldErrors): ServerFieldError[] {
  if (Array.isArray(errors)) return [...(errors as ReadonlyArray<ServerFieldError>)];
  return Object.entries(errors as Record<string, string>).map(([field, message]) => ({ field, message }));
}

interface RouteResult {
  /** 最靠前的出错步骤下标;-1 = 一条都没认出。 */
  target: number;
  /** 写入了报错的步骤键。 */
  touched: string[];
  unmatched: ServerFieldError[];
}

/** 逐步回填:每步只写自己已登记的字段,剩下的交给下一步。 */
function routeServerErrors(steps: StepList, registry: ReadonlyMap<string, StepEntry>, errors: ServerFieldErrors): RouteResult {
  let remaining: ServerFieldErrors = errors;
  const result: RouteResult = { target: -1, touched: [], unmatched: [] };
  steps.forEach((step, index) => {
    const entry = registry.get(step.name);
    if (!entry) return;
    const before = errorCount(remaining);
    remaining = entry.serverErrors.setErrors(remaining).unmatched;
    if (remaining.length === before) return;
    result.touched.push(step.name);
    if (result.target < 0) result.target = index;
  });
  result.unmatched = asList(remaining);
  return result;
}

function clampIndex(index: number, length: number): number {
  return Math.min(Math.max(0, index), Math.max(0, length - 1));
}

type ControllerOptions<T extends object> = Pick<StepsFormProps<T>, "current" | "defaultCurrent" | "onCurrentChange" | "onFinish"> & {
  steps: StepList;
};

function useCurrentStep<T extends object>({ current, defaultCurrent = 0, onCurrentChange, steps }: ControllerOptions<T>) {
  const [inner, setInner] = useState(defaultCurrent);
  const active = clampIndex(current ?? inner, steps.length);
  const goTo = (index: number) => {
    const next = clampIndex(index, steps.length);
    if (next === active) return;
    if (current === undefined) setInner(next);
    onCurrentChange?.(next);
  };
  return { active, goTo };
}

function useSummaries(registry: ReadonlyMap<string, StepEntry>) {
  const [summaries, setSummaries] = useState<Summaries>({});
  /** 提交失败 / 服务端回填后:列出本步当前全部错误并重新聚焦汇总。 */
  const show = (key: string) => {
    const entry = registry.get(key);
    if (!entry) return;
    setSummaries((prev) => ({ ...prev, [key]: { items: formErrorSummaryItems(entry.form), attempt: (prev[key]?.attempt ?? 0) + 1 } }));
  };
  /** 字段变化后同步条目(改对的字段从汇总里消失);没出过汇总的步骤不出。 */
  const refresh = (key: string) => {
    const entry = registry.get(key);
    if (!entry) return;
    setSummaries((prev) => (prev[key] ? { ...prev, [key]: { ...prev[key], items: formErrorSummaryItems(entry.form) } } : prev));
  };
  const hide = (key: string) =>
    setSummaries((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  return { summaries, show, refresh, hide };
}


type FinishOptions<T extends object> = ControllerOptions<T> & Pick<StepsFormProps<T>, "onError">;

/** 按步骤顺序列出已登记的步骤 Form。 */
function stepForms(steps: StepList, registry: ReadonlyMap<string, StepEntry>) {
  return steps.flatMap((step) => {
    const entry = registry.get(step.name);
    return entry ? [{ key: step.name, form: entry.form }] : [];
  });
}

/** 校验除 `skip` 外的全部步骤;返回校验失败的步骤键(按步骤顺序)。 */
async function invalidSteps(steps: StepList, registry: ReadonlyMap<string, StepEntry>, skip: number): Promise<string[]> {
  const checks = stepForms(steps, registry)
    .filter(({ key }) => key !== steps[skip]?.name)
    .map(({ key, form }) => form.validateFields().then(
      () => null,
      () => key,
    ));
  return (await Promise.all(checks)).filter((key): key is string => key !== null);
}

/** 进行中标记:ref 防重入 + state 驱动按钮;期间有改动则记下(成功后不解除守卫,最后的改动不会悄悄丢)。 */
function useBusy() {
  const busyRef = useRef(false);
  const editedWhileBusy = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    editedWhileBusy.current = false;
    setBusy(true);
    try {
      await task();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return { busy, busyRef, editedWhileBusy, run };
}

export function useStepsFormController<T extends object>(options: FinishOptions<T>) {
  const { steps, onFinish, onError } = options;
  const registry = useRef(new Map<string, StepEntry>()).current;
  const [dirty, setDirty] = useState(false);
  const work = useBusy();
  const { active, goTo } = useCurrentStep(options);
  const summary = useSummaries(registry);

  const showErrors = (keys: ReadonlyArray<string>) => {
    const target = steps.findIndex((step) => keys.includes(step.name));
    if (target >= 0) goTo(target);
    keys.forEach(summary.show);
  };

  const helpers: StepsFormHelpers = {
    setErrors(errors): ServerErrorsResult {
      const routed = routeServerErrors(steps, registry, errors);
      showErrors(routed.touched);
      return { unmatched: routed.unmatched };
    },
  };

  const submitAll = async (index: number) => {
    const invalid = await invalidSteps(steps, registry, index);
    if (invalid.length > 0) return showErrors(invalid);
    const values = mergeStepValues(stepForms(steps, registry)) as T;
    if ((await onFinish?.(values, helpers)) === false) return;
    if (!work.editedWhileBusy.current) setDirty(false);
  };

  const runFinish = async (index: number, values: StepsFormValues) => {
    const step = steps[index];
    summary.hide(step.name);
    if ((await step.onFinish?.(values, helpers)) === false) return;
    if (index < steps.length - 1) return goTo(index + 1);
    await submitAll(index);
  };

  const finishStep = (index: number, values: StepsFormValues) =>
    work.run(async () => {
      try {
        await runFinish(index, values);
      } catch (error) {
        // 停在本步;宿主没接 onError 时照常抛出(交给宿主的全局错误上报)。
        if (!onError) throw error;
        onError(error);
      }
    });

  return {
    active,
    busy: work.busy,
    dirty,
    summaries: summary.summaries,
    registry,
    goTo,
    finishStep,
    failStep: summary.show,
    fieldsChanged: summary.refresh,
    markDirty: () => {
      if (work.busyRef.current) work.editedWhileBusy.current = true;
      setDirty(true);
    },
  };
}

export type StepsFormController = ReturnType<typeof useStepsFormController>;
