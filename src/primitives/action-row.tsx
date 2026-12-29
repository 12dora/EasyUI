"use client";

import { useId, type AriaAttributes, type ButtonHTMLAttributes, type ReactNode, type Ref } from "react";

import { Icon } from "../icons/icon";
import { Button } from "./button";
import { FEEDBACK_GLYPH, FEEDBACK_INK_ON_SOFT } from "./feedback-tone";
import { hasContent } from "./has-content";
import { partId } from "./test-id";

type DialogSubmitButtonProps = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "autoFocus" | "className" | "disabled" | "id" | "name" | "title" | "value"> &
  AriaAttributes &
  Record<`data-${string}`, string | boolean | undefined>;

/**
 * 表单正文里的纵向节奏:直接放在 `<form>` 里、紧跟一个字段 / 表单栅格 / 表单分区 / `FormLayout` 的动作行,上方留分组间距(`--ui-gap-lg`:动作行与字段是两组,比字段行距大一档),
 * 与 `Field` 的 `FIELD_STACK_CLASS` 同一手法 —— 宿主不必记得给表单加 `ui-stack`,输入框不会和「取消 / 保存」贴在一起。
 * 整个选择器包在 `:where()` 里(零特异性):宿主在动作行上写的 `mt-*` 照常覆盖;`.ui-stack` / 块级外边距与它是同一个 margin-top,不叠加。
 * 对话框 / 抽屉 / 表单页脚里的动作行不是字段的兄弟,不受影响;antd `layout="inline"` 的横排表单也不受影响。完整字面量,Tailwind 才扫得到。
 */
const ACTION_ROW_STACK_CLASS =
  "[:where(form:not(.ant-form-inline)>:is([data-part=field],[data-part=form-grid],[data-part=form-section],[data-part=form-layout])+&)]:mt-[var(--ui-gap-lg,16px)]";

/**
 * 表单 / 页脚动作行:右侧(或缺省)排操作按钮,可选 `left` 靠左。
 * 直接放在 `<form>` 里、紧跟字段 / FormGrid / FormSection 时上方自动留分组间距(`--ui-gap-lg`)。
 * 对话框底栏的「取消 / 提交」用 `DialogFormActions`。
 */
export function ActionRow({
  left,
  children,
  align = "right",
  className = "",
  testId,
}: {
  left?: ReactNode;
  testId?: string;
  children: ReactNode;
  align?: "right" | "between";
  className?: string;
}) {
  const layout = align === "between" ? "justify-between" : "justify-end";
  // 工作区窄时才换行:360px 的 sheet 里「取消 + 一个长标签的提交按钮」放不下一行,
  // 不换行会把按钮挤出可视区。工作区 ≥ ws-sm 维持单行(换行会让对齐看起来在抖)。
  return (
    <div className={`flex flex-wrap items-center gap-2 ws-sm:flex-nowrap ${ACTION_ROW_STACK_CLASS} ${layout} ${className}`} data-part="action-row" data-test-id={testId}>
      {left && <div className="mr-auto" data-test-id={partId(testId, "left")}>{left}</div>}
      {children}
    </div>
  );
}

/** 合并若干描述 id(空值跳过);全空时不落属性。 */
function describedByIds(...ids: (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

const FOOTER_ERROR_CLASS = `flex min-w-0 basis-full items-start gap-1.5 text-caption ${FEEDBACK_INK_ON_SOFT.error.text} ws-sm:flex-1`;

function FooterError({ id, testId, children }: { id: string; testId?: string; children: ReactNode }) {
  return (
    <div id={id} role="alert" className={FOOTER_ERROR_CLASS} data-part="footer-error" data-test-id={testId}>
      <span className="flex h-4.5 shrink-0 items-center">
        <Icon glyph={FEEDBACK_GLYPH.error} size={14} />
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

/**
 * 对话框 / 抽屉底部的「取消 + 提交」动作行。
 *
 * `submitType`(默认 `"button"`)决定提交按钮是自己处理点击,还是委托给外层 `<form>`:
 * - `"button"` —— 历史行为,点击直接调 `onSubmit`,外面没有 `<form>` 也能用;
 * - `"submit"` —— 按钮变成 `type="submit"` 且**不再挂 onClick**(否则 Enter / 点击会各打一次
 *   请求),提交由外层的 `Form` 统一收口。这条路径才有「输入框里按 Enter 直接提交」。
 *   `onSubmit` 仍然要传:它是同一个处理函数,交给 `<Form onSubmit={…}>`,这里留着是为了
 *   两种模式的调用点长得一样。用法示例见 `Form` 的文档注释。
 *
 * `submitFormId` 是给「动作行挂在 Dialog 的 `footer`、表单体在 `children`」这种版式用的:
 * 页脚渲染在 `<form>` 外面,`type="submit"` 单靠 DOM 层级找不到它要提交的表单,于是
 * Enter 与点击都落空。把同一个 id 给 `<Form id={…}>` 和这里,按钮就通过原生的
 * `form` 属性认领那个表单 —— 它同时也重新成为该表单的默认提交按钮,输入框里按 Enter
 * 才有地方去。表单体与动作行在同一棵 `<form>` 里时不需要这个 prop。
 *
 * `error` 是提交失败的就地提示:渲染在按钮左侧(`role="alert"`,图标 + 文字,与 `InlineNotice` 的错误语气同色),
 * 工作区窄时独占一行、排在按钮之上,≥ ws-sm 与按钮同一行、占满左侧余宽(有提示时动作行占满页脚整行,否则右对齐的行只有内容宽,提示左侧会空出一截)。
 * 是否渲染按 `hasContent` 判定:`null` / `undefined` / 布尔 / 空串 / 空数组不渲染,`0` 照常显示。
 *
 * 两种模式下 `blockedReason` 都仍然拦得住:阻断态的 `Button` 会 `preventDefault()`,
 * 原生提交同样走不出去。
 */
export function DialogFormActions({
  cancelLabel,
  submitLabel,
  onCancel,
  onSubmit,
  busy,
  cancelDisabled,
  blockedReason,
  blockedToastVariant,
  onBlockedSubmit,
  testId,
  submitButtonProps,
  submitVariant = "primary",
  submitType = "button",
  submitFormId,
  cancelButtonRef,
  error,
}: {
  cancelLabel: string;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: () => void;
  /** 提交进行中:提交按钮转圈、取消 `aria-disabled`(不可点、保留焦点;与 Form / Dialog 的 `busy` 同一个值)。 */
  busy?: boolean;
  cancelDisabled?: boolean;
  blockedReason?: string;
  blockedToastVariant?: "warning" | "error";
  onBlockedSubmit?: () => void;
  /** 动作行根 `${testId}`;取消 `-cancel`,提交 `-submit`。 */
  testId?: string;
  submitButtonProps?: DialogSubmitButtonProps;
  submitVariant?: "primary" | "danger";
  submitType?: "button" | "submit";
  /** 表单体所在 `<form>` 的 id;仅在 `submitType="submit"` 且动作行渲染在该表单之外时需要。 */
  submitFormId?: string;
  /** 取消按钮的 ref:破坏性确认对话框把初始焦点放在「取消」上。 */
  cancelButtonRef?: Ref<HTMLButtonElement>;
  /** 提交失败提示,显示在按钮左侧;`${testId}-error`。 */
  error?: ReactNode;
}) {
  const delegatesToForm = submitType === "submit";
  const showError = hasContent(error);
  const errorId = useId();
  // 提交按钮把失败提示作为描述:读屏聚焦按钮时能读到为什么上次没成功;宿主自带的描述保留。
  const describedBy = describedByIds(submitButtonProps?.["aria-describedby"], showError ? errorId : undefined);

  return (
    <ActionRow testId={testId} className={showError ? "w-full" : ""}>
      {showError ? <FooterError id={errorId} testId={partId(testId, "error")}>{error}</FooterError> : null}
      <Button ref={cancelButtonRef} type="button" variant="ghost" onClick={onCancel} disabled={cancelDisabled} aria-disabled={busy || undefined} testId={partId(testId, "cancel")}>
        {cancelLabel}
      </Button>
      <Button
        {...submitButtonProps}
        aria-describedby={describedBy}
        type={submitType}
        form={delegatesToForm ? submitFormId : undefined}
        variant={submitVariant}
        onClick={delegatesToForm ? undefined : onSubmit}
        busy={busy}
        blockedReason={blockedReason}
        blockedToastVariant={blockedToastVariant}
        onBlockedClick={onBlockedSubmit}
        testId={partId(testId, "submit")}
      >
        {submitLabel}
      </Button>
    </ActionRow>
  );
}
