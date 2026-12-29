"use client";

import type { KeyboardEvent, ReactNode } from "react";
import type { MotionProp } from "../motion-policy";
import type { FilterBarLabels } from "./filter-bar-labels";
import { Button } from "./button";
import { FilterChevron } from "./filter-bar-disclosure";
import { isImeKeyEvent } from "./ime";
import { partId } from "./test-id";

/**
 * 筛选栏绑定的表单:结构上与 antd `FormInstance` 兼容(直接传 `Form.useForm()` 的实例),
 * primitives 不依赖 antd。宿主把 FilterBar 放进 `<Form form={form} onFinish={…}>`,子节点用 `FormField`。
 */
export interface FilterBarForm {
  submit: () => void;
  resetFields: () => void;
}

/** 回车即提交的输入框类型;复选 / 单选 / 按钮类不算。 */
const TEXT_INPUT_TYPES = new Set(["", "text", "search", "number", "tel", "email", "url", "password", "date", "datetime-local", "month", "week", "time"]);

/** 该回车是否该提交:单行输入框、非输入法组字、未被控件自身处理;下拉(combobox)里回车照旧选项 / 展开。 */
function submitsOnEnter(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key !== "Enter" || event.defaultPrevented || isImeKeyEvent(event.nativeEvent)) return false;
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return false;
  if (target.getAttribute("role") === "combobox") return false;
  return TEXT_INPUT_TYPES.has(target.type) || !target.hasAttribute("type");
}

/**
 * 控件区的回车提交:阻止浏览器的隐式提交(避免与 `form.submit()` 重复触发 onFinish),改为调用一次 `form.submit()`。
 * 未绑定 form 时返回 undefined(不挂监听)。
 */
export function enterSubmitHandler(form: FilterBarForm | undefined) {
  if (!form) return undefined;
  return (event: KeyboardEvent<HTMLElement>) => {
    if (!submitsOnEnter(event)) return;
    event.preventDefault();
    form.submit();
  };
}

interface FormActionsProps {
  form: FilterBarForm | undefined;
  onReset?: () => void;
  text: FilterBarLabels;
  testId?: string;
}

/** 绑定 form 时的「查询」「重置」;重置 = `resetFields()` 回到初始值,再通知宿主(如重新查询)。 */
export function FilterFormActions({ form, onReset, text, testId }: FormActionsProps) {
  if (!form) return null;
  return (
    <>
      <Button variant="primary" onClick={() => form.submit()} testId={partId(testId, "submit")} data-part="filter-submit">
        {text.submit}
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          form.resetFields();
          onReset?.();
        }}
        testId={partId(testId, "reset")}
        data-part="filter-reset"
      >
        {text.reset}
      </Button>
    </>
  );
}

interface ToggleProps {
  collapsed: boolean;
  activeHidden: number;
  controls: string;
  text: FilterBarLabels;
  onToggle: () => void;
  motion?: MotionProp;
  testId?: string;
}

/** 桌面的「展开(N) / 收起」:链接档文字按钮 + 箭头,N = 收起区里生效中的条件数。 */
export function FilterCollapseToggle({ collapsed, activeHidden, controls, text, onToggle, motion, testId }: ToggleProps) {
  return (
    <Button
      variant="ghost"
      aria-expanded={!collapsed}
      aria-controls={controls}
      data-part="filter-collapse-toggle"
      data-active-count={activeHidden}
      testId={partId(testId, "toggle")}
      onClick={onToggle}
    >
      <span>{collapsed ? text.expand(activeHidden) : text.collapse}</span>
      <FilterChevron open={!collapsed} motion={motion} />
    </Button>
  );
}

/** 操作区:查询 / 重置 → 宿主 trailing → 展开开关,整体靠右。 */
export function FilterActionsCell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={["flex flex-wrap items-center justify-end gap-2", className].filter(Boolean).join(" ")} data-part="filter-actions">
      {children}
    </div>
  );
}
