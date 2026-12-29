"use client";

import { createContext } from "react";

import type { NavClickEvent } from "../router/plain-nav-click";

/**
 * 内部通道(不导出到入口):菜单里的导航项被点击时,先于 `onSelect` 把那次点击告诉外层(如 TabList 的「+N」菜单,
 * 据此区分普通点击与新开标签页)。公开的 `ActionMenuItem.onSelect` 仍是无参回调。
 */
export const MenuLinkClickContext = createContext<((key: string, event: NavClickEvent) => void) | null>(null);
