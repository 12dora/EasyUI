"use client";

import { useCallback, useEffect, useId, useMemo, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";

import {
  assertHotkeyAllowed,
  matchesQuestionCombo,
  PAGE_SCOPE,
  shouldIgnoreHotkeyEvent,
  splitQuestionCombos,
  type QuestionCombo,
} from "./hotkey-format";
import { useHotkeyRegistry, useHotkeysAvailable } from "./hotkey-registry";

export interface UseHotkeyOptions {
  /** 帮助对话框里的说明;不给则不列入帮助。 */
  readonly description?: string;
  /** 作用域:`"page"`(缺省,模态层显示时挂起)、`"global"`(始终生效)或自定义分组名(同 page 规则)。 */
  readonly scope?: string;
  /** 缺省 true。 */
  readonly enabled?: boolean;
  /** 焦点在 input / textarea / select 里也触发;缺省 false。 */
  readonly enableOnFormTags?: boolean;
  /** 缺省 true:触发时阻止浏览器默认行为(如 ⌘S 保存网页)。 */
  readonly preventDefault?: boolean;
}

interface HotkeyBindOptions {
  enableOnFormTags: boolean;
  preventDefault: boolean;
  description: string | undefined;
}

interface HotkeyBindings {
  rest: string;
  question: readonly QuestionCombo[];
  fire: (event: KeyboardEvent) => void;
  base: HotkeyBindOptions;
  active: boolean;
  scope: string;
}

function resolvedHotkeyOptions(options: UseHotkeyOptions): Required<Pick<UseHotkeyOptions, "scope" | "enabled" | "enableOnFormTags" | "preventDefault">> & Pick<UseHotkeyOptions, "description"> {
  return {
    description: options.description,
    scope: options.scope ?? PAGE_SCOPE,
    enabled: options.enabled ?? true,
    enableOnFormTags: options.enableOnFormTags ?? false,
    preventDefault: options.preventDefault ?? true,
  };
}

function hotkeyIsActive(allowed: boolean, enabled: boolean, available: boolean): boolean {
  return allowed && enabled && available;
}

function useHotkeyFire(handler: (event: KeyboardEvent) => void): (event: KeyboardEvent) => void {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  // 身份稳定:每个页面快捷键不必每次渲染新建一个回调;最新的 handler 经 ref 读取。
  return useCallback((event: KeyboardEvent) => handlerRef.current(event), []);
}

function ignoreWhenScope(scope: string) {
  return (event: KeyboardEvent) => shouldIgnoreHotkeyEvent(event, scope);
}

function ignoreWhenQuestion(scope: string, question: readonly QuestionCombo[]) {
  return (event: KeyboardEvent) => !matchesQuestionCombo(event, question) || shouldIgnoreHotkeyEvent(event, scope);
}

function useHotkeyBindings({ rest, question, fire, base, active, scope }: HotkeyBindings): void {
  // react-hotkeys-hook 把 ignoreEventWhen 放在 ref 里按事件读取,不参与重新绑定;稳定身份只为省掉每次渲染的新建。
  const ignoreScope = useMemo(() => ignoreWhenScope(scope), [scope]);
  const ignoreQuestion = useMemo(() => ignoreWhenQuestion(scope, question), [scope, question]);
  useHotkeys(rest || "f24", fire, {
    ...base,
    enabled: active && rest !== "",
    ignoreEventWhen: ignoreScope,
  }, [scope]);
  // 「?」按产生的字符匹配:非美式布局(DE / FR)上 ? 不是 Shift+/。只放过产生 ? 必需的 Shift,Ctrl / ⌘ / Alt 仍按各组合核对。
  useHotkeys("?", fire, {
    ...base,
    enabled: active && question.length > 0,
    useKey: true,
    ignoreModifiers: true,
    ignoreEventWhen: ignoreQuestion,
  }, [scope, question]);
}

/**
 * 注册一个快捷键(react-hotkeys-hook 的薄封装)。`keys` 形如 `"mod+s"`、`"g, shift+/"`;`mod` = Mac ⌘ / 其它 Ctrl。
 * `"?"` 按字符匹配(各键盘布局通用,只放过 Shift;`"ctrl+?"` 仍要求 Ctrl,同串里的其它组合照常核对修饰键)。规则:不能绑 Esc(开发环境抛错);输入法组字中忽略;page 与自定义作用域在模态层(对话框 / 侧滑 / 抽屉)显示时挂起;
 * 触屏专用设备与钉钉内整体关闭;放在 `HotkeyProvider` 里时进入「?」帮助列表。
 */
export function useHotkey(keys: string, handler: (event: KeyboardEvent) => void, options: UseHotkeyOptions = {}): void {
  const { description, scope, enabled, enableOnFormTags, preventDefault } = resolvedHotkeyOptions(options);
  const allowed = assertHotkeyAllowed(keys);
  const available = useHotkeysAvailable();
  const active = hotkeyIsActive(allowed, enabled, available);
  const fire = useHotkeyFire(handler);
  const { rest, question } = useMemo(() => splitQuestionCombos(keys), [keys]);
  useHotkeyBindings({ rest, question, fire, base: { enableOnFormTags, preventDefault, description }, active, scope });
  useRegisterHotkey(active, keys, description, scope);
}

function useRegisterHotkey(active: boolean, keys: string, description: string | undefined, scope: string): void {
  const id = useId();
  const registry = useHotkeyRegistry();
  useEffect(() => {
    if (!active || !registry || !description) return undefined;
    return registry.register({ id, keys, description, scope });
  }, [active, registry, id, keys, description, scope]);
}
