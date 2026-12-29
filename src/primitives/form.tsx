"use client";

import type { CSSProperties, FormEvent, ReactNode, Ref } from "react";

import { formAutoComplete } from "../autocomplete-default";

/**
 * 业务表单的 `<form>` 外壳 —— 让「填完按回车提交」这件事重新成立。
 *
 * 背景:本套件里的表单历来是一堆 `<Field>` 加一个 `DialogFormActions`,整体不是 `<form>`,
 * 提交按钮也是 `type="button"`,于是在输入框里按 Enter 什么也不会发生。桌面端密集录入的
 * 用户(以及所有靠键盘操作的用户)只能每次都把手移到鼠标上点按钮。
 *
 * 用法:把对话框 / 抽屉的表单体包起来,提交动作交给 `onSubmit`,并把
 * `DialogFormActions` 的 `submitType` 打到 `"submit"`,让按钮委托给这个 `<form>`:
 *
 * ```tsx
 * <Form onSubmit={handleSave} busy={saving}>
 *   <FormGrid>
 *     <Field label={t("name")}>
 *       <Input value={name} onChange={(event) => setName(event.target.value)} />
 *     </Field>
 *   </FormGrid>
 *   <DialogFormActions
 *     submitType="submit"
 *     cancelLabel={t("cancel")}
 *     submitLabel={t("save")}
 *     onCancel={close}
 *     onSubmit={handleSave}
 *     busy={saving}
 *   />
 * </Form>
 * ```
 *
 * 纵向间距不用宿主写:直接子元素里「字段 → 字段」由 `Field` 留(字段行距 `--ui-gap-md`)、「字段 / 栅格 / 分区 → 动作行」由 `ActionRow`
 * (`DialogFormActions`)留(分组间距 `--ui-gap-lg`,比字段行距大一档;0.51.1)。本组件不给子元素统一加 `ui-stack`:那会给紧跟其后的
 * `FormFooter`(自带分隔线与上留白)、`FormErrorSummary` 等再垫一段外边距;其他块之间要行距时宿主自己写 `className="ui-stack"`。
 *
 * 三条约定:
 * - 永远 `preventDefault()`:提交只走 `onSubmit`,不会触发原生的整页导航;
 * - `busy` 期间的提交直接丢弃(连点 Enter / 回车加点按钮都不会打出第二个请求),
 *   同时把 `aria-busy` 播报给读屏;
 * - 默认 `noValidate`:原生校验气泡不跟随应用语言、样式也不受控,校验反馈一律走
 *   `Field` 的 `error` 与按钮的 `blockedReason`。需要原生校验的场景显式传 `noValidate={false}`。
 *
 * 默认 `autoComplete="off"`:表单里的输入框不弹浏览器输入历史(口径见 autocomplete-default.ts);
 * 登录等需要浏览器填充的表单显式传 `autoComplete`,或在输入框上写 `autoComplete="username"` 等。
 *
 * 注意 `onSubmit` 不接收事件对象:`preventDefault` 已经做完,业务侧不需要它。
 */
export function Form({
  children,
  onSubmit,
  busy,
  noValidate = true,
  autoComplete,
  className = "",
  id,
  "aria-labelledby": ariaLabelledBy,
  style,
  ref,
  testId,
}: {
  children: ReactNode;
  onSubmit: () => void;
  busy?: boolean;
  noValidate?: boolean;
  /** 缺省 `"off"`;显式值原样生效。 */
  autoComplete?: string;
  className?: string;
  id?: string;
  "aria-labelledby"?: string;
  style?: CSSProperties;
  /** React 19:ref 是普通 prop,宿主需要 `requestSubmit()` 等原生能力时直接拿到 form 节点。 */
  ref?: Ref<HTMLFormElement>;
  testId?: string;
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    onSubmit();
  }

  return (
    <form
      id={id}
      noValidate={noValidate}
      autoComplete={formAutoComplete(autoComplete)}
      onSubmit={handleSubmit}
      aria-busy={busy ? true : undefined}
      aria-labelledby={ariaLabelledBy}
      className={className}
      style={style}
      ref={ref}
      data-test-id={testId}
    >
      {children}
    </form>
  );
}
