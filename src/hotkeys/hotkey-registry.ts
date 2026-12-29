"use client";

import { createContext, useContext } from "react";

import { useMediaQuery } from "../primitives/media-query-store";
import { isInDingTalk } from "../dingtalk/jsapi";

/** 注册表里的一条快捷键(帮助对话框按 `scope` 分组列出)。 */
export interface HotkeyEntry {
  readonly id: string;
  readonly keys: string;
  readonly description: string;
  readonly scope: string;
}

export interface HotkeyRegistry {
  readonly register: (entry: HotkeyEntry) => () => void;
}

export const HotkeyRegistryContext = createContext<HotkeyRegistry | null>(null);

export function useHotkeyRegistry(): HotkeyRegistry | null {
  return useContext(HotkeyRegistryContext);
}

/** 宿主是否支持快捷键:只有触屏(无精确指针)的设备、钉钉 WebView 里一律关闭。 */
export function useHotkeysAvailable(): boolean {
  const coarse = useMediaQuery("(pointer: coarse)");
  const anyFine = useMediaQuery("(any-pointer: fine)");
  if (coarse && !anyFine) return false;
  return !isInDingTalk();
}
