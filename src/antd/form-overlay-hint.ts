"use client";

import { useCallback } from "react";

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 table-scroll)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 字段数 ≤ 此值的表单用侧滑窗会留下整列空白,提示改用 `FormDialog`。 */
const FEW_FIELDS_MAX = 2;

const warned = new Set<string>();

/**
 * 开发期提示:侧滑窗正文挂载后只有 1–2 个字段(`data-part="field"`)时提示改用 `FormDialog`(每个标题报一次)。
 * 生产构建里 `process.env.NODE_ENV` 被内联,整个检查随死代码消除;返回的 ref 回调在生产里是空函数。
 */
export function useFewFieldsHint(title: string): (node: HTMLElement | null) => void {
  return useCallback(
    (node: HTMLElement | null) => {
      if (process.env.NODE_ENV === "production" || !node || warned.has(title)) return;
      const count = node.querySelectorAll('[data-part="field"]').length;
      if (count < 1 || count > FEW_FIELDS_MAX) return;
      warned.add(title);
      // eslint-disable-next-line no-console -- 开发期用法提示
      console.warn(`[easyui/FormSlideOver] 「${title}」只有 ${count} 个字段:这类短动作用 FormDialog(居中紧凑对话框),不要开整高侧滑窗。`);
    },
    [title],
  );
}

/** 测试用:清掉「已报过」记录。 */
export function resetFewFieldsHint(): void {
  warned.clear();
}
