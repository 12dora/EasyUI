"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, type Ref, type RefCallback } from "react";

/**
 * 区间选择器有两个输入框,antd 会把同一份 `data-*` 落到两个框上 —— 同一个 `data-test-id` 出现两次,
 * 定位器严格模式下直接报错。这里按 `testId` 给两个框分别写 `${testId}-start` / `${testId}-end`。
 *
 * 通过选择器的 ref(antd 的 `nativeElement`)找到输入框:参数变了、选择器实例换了才补写,值已一致的属性不重写。
 */
function rangeRootOf(instance: unknown): HTMLElement | null {
  if (typeof instance !== "object" || instance === null || !("nativeElement" in instance)) return null;
  const root = instance.nativeElement;
  return root instanceof HTMLElement ? root : null;
}

/** 值已一致时不写:避免无谓的属性变更(观察器、样式失效)。 */
function setAttr(el: Element, name: string, value: string): void {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function anchorTestIds(start: HTMLInputElement | undefined, end: HTMLInputElement | undefined, testId: string): void {
  if (start) setAttr(start, "data-test-id", `${testId}-start`);
  if (end) setAttr(end, "data-test-id", `${testId}-end`);
}

/** 结束框的 id 是库派生的(不是宿主给的):开始框 id 变了要跟着改。 */
const derivedEndIds = new WeakSet<HTMLInputElement>();

function deriveEndId(start: HTMLInputElement | undefined, end: HTMLInputElement | undefined): void {
  if (!end || !start?.id) return;
  if (end.id && !derivedEndIds.has(end)) return;
  setAttr(end, "id", `${start.id}-end`);
  derivedEndIds.add(end);
}

function nameRange(start: HTMLInputElement | undefined, end: HTMLInputElement | undefined, names: RangeNames): void {
  // antd 只给开始框写 id;结束框要引用自己(与 Field 标签合成名称)就需要一个不重复的 id。
  deriveEndId(start, end);
  nameInput(start, names.start, names);
  nameInput(end, names.end, names);
}

function applyRangeAnchors(instance: unknown, testId: string | undefined, names?: RangeNames): void {
  if (testId === undefined && names === undefined) return;
  const root = rangeRootOf(instance);
  if (!root) return;
  const [start, end] = Array.from(root.querySelectorAll("input"));
  if (testId !== undefined) anchorTestIds(start, end, testId);
  if (names) nameRange(start, end, names);
}

/**
 * 两个输入框各自的可访问名称:antd 会把同一个 `aria-label` 落到两个框上,读屏分不出开始 / 结束。
 * 有组名(宿主的 `aria-label`)时是「组名 开始时间」;否则框名是「开始时间」,并带上 Field 标签(`labelId`):「班次 开始时间」。
 */
export interface RangeNames {
  start: string;
  end: string;
  group?: string;
  labelId?: string;
}

function nameInput(input: HTMLInputElement | undefined, text: string, names: RangeNames): void {
  if (!input) return;
  if (names.group) {
    setAttr(input, "aria-label", `${names.group} ${text}`);
    // `aria-labelledby` 压过 `aria-label`:组名后来才给(不重挂)时,先前按 Field 标签写上的引用要撤掉,否则旧名称还在。
    if (input.hasAttribute("aria-labelledby")) input.removeAttribute("aria-labelledby");
    return;
  }
  setAttr(input, "aria-label", text);
  if (names.labelId && input.id) setAttr(input, "aria-labelledby", `${names.labelId} ${input.id}`);
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}

interface AnchorArgs {
  readonly testId: string | undefined;
  readonly names: RangeNames | undefined;
}

/**
 * 返回要交给选择器的 ref(同时转交宿主自己传的 ref)。`idSource` 是交给选择器的 `id`(antd 由它派生开始框 id):
 * 它变了,结束框的 id 与引用开始框的 `aria-labelledby` 要重新写。
 */
export function useRangeAnchors(testId: string | undefined, hostRef: Ref<unknown> | undefined, names?: RangeNames, idSource?: string): RefCallback<unknown> {
  const instance = useRef<unknown>(null);
  const latest = useRef<AnchorArgs>({ testId, names });
  // 最近一次补写过的选择器根节点:antd 每次提交都会重建句柄(ref 回调随之再调),根节点没换就不必再扫输入框。
  const anchoredRoot = useRef<HTMLElement | null>(null);
  // 名称对象每次渲染都是新的:按字段值稳定下来,作为副作用的依赖。
  const { start, end, group, labelId } = names ?? {};
  const stableNames = useMemo<RangeNames | undefined>(() => (start === undefined || end === undefined ? undefined : { start, end, group, labelId }), [start, end, group, labelId]);
  useLayoutEffect(() => {
    latest.current = { testId, names: stableNames };
    anchoredRoot.current = rangeRootOf(instance.current);
    applyRangeAnchors(instance.current, testId, stableNames);
  }, [testId, stableNames, idSource]);
  return useCallback(
    (next: unknown) => {
      instance.current = next;
      assignRef(hostRef, next);
      // 选择器重挂(根节点换了):输入框是新节点,按最近一次的参数补写;根节点没换(只是句柄重建)不扫。
      const root = rangeRootOf(next);
      if (root === null || root === anchoredRoot.current) return;
      anchoredRoot.current = root;
      applyRangeAnchors(next, latest.current.testId, latest.current.names);
    },
    [hostRef],
  );
}
