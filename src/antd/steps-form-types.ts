/**
 * StepsForm 的公开类型(纯类型,无运行时代码)。
 */
import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import type { FormFooterPlacement } from "../primitives/form-footer";
import type { UnsavedChangesOptions } from "../primitives/unsaved-changes";
import type { ServerErrorsResult, ServerFieldErrors } from "./form-field-server-errors";
import type { StepsFormLabels } from "./steps-form-labels";

export type StepsFormValues = Record<string, unknown>;

/** 交给每个 onFinish 的工具:服务端报错按字段分派到所属步骤。 */
export interface StepsFormHelpers {
  /**
   * 把服务端字段报错写到各自所在的步骤(字段 → 步骤映射取自各步已登记的字段),
   * 跳到最靠前的出错步骤,并把焦点放到该步的错误汇总标题(汇总里的链接可跳到字段);
   * 表单里找不到的字段作为 `unmatched` 返回。
   */
  setErrors(errors: ServerFieldErrors): ServerErrorsResult;
}

/** 返回 `false` = 停在本步(例如服务端报错);其余(含 void)= 继续。 */
export type StepsFormFinishResult = boolean | void;

export interface StepsFormStepProps<V extends object = StepsFormValues> {
  /** 步骤键(唯一);也用来拼本步 antd Form 的 `name` 与 testId。 */
  name: string;
  title: ReactNode;
  /** Stepper 上的次要说明。 */
  description?: ReactNode;
  initialValues?: Partial<V>;
  /** 本步校验通过后调用;返回 `false` 停在本步。进行中底栏按钮为 busy。 */
  onFinish?: (values: V, helpers: StepsFormHelpers) => StepsFormFinishResult | Promise<StepsFormFinishResult>;
  children?: ReactNode;
}

export interface StepsFormProps<T extends object = StepsFormValues> {
  /** `StepsForm.Step` 列表,顺序即步骤顺序。 */
  children: ReactNode;
  /** 受控当前步(0 起);配 `onCurrentChange`。可直接跳到任一步(如恢复草稿):所有步骤一开始就挂上,最后提交时统一校验。 */
  current?: number;
  /** 非受控初始步,缺省 0。 */
  defaultCurrent?: number;
  onCurrentChange?: (current: number) => void;
  /**
   * 最后「提交」:最后一步校验通过且其 onFinish 未返回 false,再校验其余所有步骤(有错则跳到最靠前的出错步),
   * 然后收到各步整份值(含 initialValues)的深合并;返回 `false` 留在当前步。
   * 每个字段只属于一步:同一对象可分在几步里填(`["contact","name"]` / `["contact","phone"]`),
   * 但同一路径不要出现在两步里(开发期提示)。
   * 提交成功后要重新开始:给 StepsForm 换一个 `key` 重挂。
   */
  onFinish?: (values: T, helpers: StepsFormHelpers) => StepsFormFinishResult | Promise<StepsFormFinishResult>;
  /** 步骤 / 最终 onFinish 抛出的异常:停在当前步并交给这里;不传则照常抛出(进宿主的全局错误上报)。 */
  onError?: (error: unknown) => void;
  /** 宽版步骤条方向;紧凑版式(手机 / 窄工作区)一律换成「第 n 步,共 m 步 + 标题」一行。 */
  orientation?: "horizontal" | "vertical";
  /** 底栏位置(同 FormFooter `placement`),缺省 `page`。 */
  footerPlacement?: FormFooterPlacement;
  /** 底栏吸底,缺省 true。 */
  footerSticky?: boolean;
  /** 未保存守卫的离开确认选项(同 `useFormGuard` 的 `leave`)。 */
  leave?: UnsavedChangesOptions;
  /** 换步动效覆盖(navigation 类);"none" 直接切换。缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  labels?: Partial<StepsFormLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}
