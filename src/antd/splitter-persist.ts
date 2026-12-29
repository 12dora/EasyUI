"use client";

/**
 * Splitter 的尺寸状态与持久化:当前尺寸(拖动 / 键盘调整)按百分比记在内存,并关联 `persistKey` 与面板标识的有序列表
 * (换了账号键或面板集合就不沿用旧尺寸);给了 `persistKey` 时拖动结束再把面板标识与百分比一起存 localStorage
 * (容器宽度变了仍然成比例;面板换了 / 换了顺序就不套用),存储不可用 / 内容损坏一律当作没有存过,写入失败静默。
 */
import { useState, useSyncExternalStore } from "react";

/** 小于它的面板占比视为折叠:折叠状态不持久化,重载后回到上次展开的尺寸。 */
const COLLAPSED_PERCENT = 0.01;

function subscribeStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readRaw(key: string | undefined): string | null {
  if (!key) return null;
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** 像素尺寸 → 百分比(不取整:取整后和不为 100,antd 会按比例缩放所有面板,没调整的面板也跟着动);总和不是正数时无法换算。 */
export function toPercents(sizes: readonly number[]): number[] | null {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (!(total > 0) || sizes.some((size) => !Number.isFinite(size) || size < 0)) return null;
  return sizes.map((size) => (size * 100) / total);
}

/** 落盘的一份尺寸:面板标识的有序列表 + 各面板百分比(四位小数)。 */
interface StoredSizes {
  panels: string[];
  sizes: number[];
}

function isPercentList(value: unknown, count: number): value is number[] {
  return Array.isArray(value) && value.length === count && value.every((item) => typeof item === "number" && Number.isFinite(item) && item >= 0);
}

function samePanels(value: unknown, panelKeys: readonly string[]): boolean {
  return Array.isArray(value) && value.length === panelKeys.length && value.every((key, index) => key === panelKeys[index]);
}

/**
 * 解析存下的尺寸:面板标识与当前面板(含顺序)完全一致才用;面板对不上、长度不符、含非数值 / 负数 / 和不为正、
 * 损坏的 JSON 一律返回 null。
 */
export function parseStoredPercents(raw: string | null, panelKeys: readonly string[]): number[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSizes> | null;
    if (!parsed || !samePanels(parsed.panels, panelKeys) || !isPercentList(parsed.sizes, panelKeys.length)) return null;
    return parsed.sizes.some((value) => value > 0) ? parsed.sizes : null;
  } catch {
    return null;
  }
}

export function hasCollapsedPanel(percents: readonly number[]): boolean {
  return percents.some((value) => value < COLLAPSED_PERCENT);
}

function writePercents(key: string, panelKeys: readonly string[], percents: readonly number[]): void {
  const stored: StoredSizes = { panels: [...panelKeys], sizes: percents.map((value) => Math.round(value * 10000) / 10000) };
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(stored));
  } catch {
    // 隐私模式 / 配额满:本次不记
  }
}

/** 一块面板的尺寸:`"30%"` 比例或 px 数字;`undefined` 由 antd 分剩余空间。 */
export type PanelSize = string | number | undefined;

export interface PersistedSizes {
  /** 受控尺寸:同一键与面板集合下的内存尺寸,否则存储值,否则 `fallback`(各面板的缺省尺寸)。 */
  sizes: readonly PanelSize[];
  /** 拖动 / 键盘调整过程中:跟随最新尺寸。 */
  onResize: (pixelSizes: number[]) => void;
  /** 调整结束或折叠 / 展开:有 `persistKey` 时落盘。 */
  onResizeEnd: (pixelSizes: number[]) => void;
}

interface LiveSizes {
  /** 产生这份尺寸时的持久化键与有序面板标识。 */
  scope: string;
  percents: number[];
}

function scopeOf(persistKey: string | undefined, panelKeys: readonly string[]): string {
  return JSON.stringify([persistKey ?? null, panelKeys]);
}

/**
 * 当前尺寸:同一个键与面板集合下的内存尺寸优先,否则取存储值(无 `persistKey` 时没有),再否则 `fallback`。
 * 尺寸始终受控:换了键或面板集合只换尺寸,antd 分栏不重挂载,面板里的内容(表单草稿、焦点)保留。
 */
export function usePersistedSizes(persistKey: string | undefined, panelKeys: readonly string[], fallback: readonly PanelSize[]): PersistedSizes {
  // useSyncExternalStore:服务端与水合首帧读到 null,水合后才取存储值,不产生水合差异。
  const raw = useSyncExternalStore(subscribeStorage, () => readRaw(persistKey), () => null);
  const [live, setLive] = useState<LiveSizes | null>(null);
  const scope = scopeOf(persistKey, panelKeys);
  const current = live?.scope === scope ? live.percents : parseStoredPercents(raw, panelKeys);
  return {
    sizes: current ? current.map((value) => `${value}%`) : fallback,
    onResize: (pixelSizes) => {
      const percents = toPercents(pixelSizes);
      if (percents) setLive({ scope, percents });
    },
    onResizeEnd: (pixelSizes) => {
      const percents = toPercents(pixelSizes);
      if (persistKey && percents && !hasCollapsedPanel(percents)) writePercents(persistKey, panelKeys, percents);
    },
  };
}
