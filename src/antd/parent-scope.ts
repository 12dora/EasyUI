"use client";

import { useEffect, useRef } from "react";

/** `onChange` 第三个参数里的来源:`auto` = 父值联动(清空 / 唯一候选自动选中),`user` = 用户操作。宿主要「用户选了才预填」时忽略 `auto`。 */
export type ChangeSource = "auto" | "user";

export interface ChangeMeta {
  source: ChangeSource;
}

/** 父值「为空」:null / undefined / "" / 空数组;空父值下依赖它的选择器禁用、不加载。 */
export function isEmptyParent(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  return Array.isArray(value) && value.length === 0;
}

/** 父值的稳定键(空 → "");对象 / 数组按内容比较,宿主每次渲染新建同内容的数组不算「变了」。 */
export function parentKeyOf(value: unknown): string {
  if (isEmptyParent(value)) return "";
  if (typeof value === "object") {
    try {
      return `o:${JSON.stringify(value)}`;
    } catch {
      return `o:${String(value)}`;
    }
  }
  return `${typeof value}:${String(value)}`;
}

/**
 * 父值的键在首次渲染之后「从有值变成另一个值 / 变空」时调用 `onChange`(取最新的函数,不因函数身份重跑);`scoped=false` 时不监听。
 * 从空变成有值不算(编辑表单异步回填:先填父字段、后填子字段,或子字段先有值父字段后到;用户先选父字段时子字段本来就是空的)。
 */
export function useParentChange(scoped: boolean, key: string, onChange: () => void): void {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  const previous = useRef(key);
  useEffect(() => {
    if (previous.current === key) return;
    const hadParent = previous.current !== "";
    previous.current = key;
    if (scoped && hadParent) latest.current();
  }, [key, scoped]);
}
