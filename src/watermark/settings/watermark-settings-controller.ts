"use client";

/**
 * 「水印」设置卡片的数据口:挂载后 `adapter.loadSettings()` 一次;编辑只改草稿,点「保存」才整份 `saveSettings()`
 * (PUT 体就是整份设置,含明水印的显示范围与深浅 / 字号 / 间距)。
 * adapter 只在挂载时与「重试」时读(宿主给内联对象、父级重渲染都不会重载冲掉草稿)。
 * 保存失败留在卡片里(不丢草稿);服务端缺加密密钥(`WATERMARK_ENVELOPE_KEY_REQUIRED`)单独给一句可操作的话。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { readErrorInfo } from "../../errors/error-info";
import { useLatestLoad } from "../../primitives/use-latest-load";
import { toast } from "../../toast";
import type { WatermarkAdapter } from "../adapter";
import { WATERMARK_CUSTOM_TEXT_MAX, type WatermarkSettings } from "../types";

/** 卡片只用到的两个口(`WatermarkAdapter` 的子集)。 */
type SettingsPort = Pick<WatermarkAdapter, "loadSettings" | "saveSettings">;

/** 保存失败的类别:缺加密密钥 / 内容不合规(422,改了才能再存)/ 其它。 */
export type WatermarkSaveError = "envelope-key" | "invalid" | "failed";

/** 服务端「启用隐水印需要加密密钥」的业务码。 */
export const WATERMARK_ENVELOPE_KEY_REQUIRED = "WATERMARK_ENVELOPE_KEY_REQUIRED";

export function watermarkSaveError(cause: unknown): WatermarkSaveError {
  const info = readErrorInfo(cause);
  if (info.code === WATERMARK_ENVELOPE_KEY_REQUIRED) return "envelope-key";
  return info.status === 422 ? "invalid" : "failed";
}

/** 控制 / 格式字符(Cc / Cf:制表符、零宽字符、双向标记等),服务端拒收。 */
const FORBIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

/** 自定义文字的客户端校验(与服务端一致:按码点计长,拒收 Cc / Cf)。 */
export function customTextProblem(text: string): "too-long" | "invalid-chars" | null {
  if ([...text.trim()].length > WATERMARK_CUSTOM_TEXT_MAX) return "too-long";
  return FORBIDDEN_CHARS.test(text) ? "invalid-chars" : null;
}

export interface WatermarkSettingsController {
  /** 已存的值(未加载 / 加载失败为 null)。 */
  value: WatermarkSettings | null;
  /** 正在编辑的一份(未加载时为 null)。 */
  draft: WatermarkSettings | null;
  loadFailed: boolean;
  saving: boolean;
  saveError: WatermarkSaveError | null;
  /** 草稿与已存值不同。 */
  dirty: boolean;
  /** 自定义文字超长。 */
  tooLong: boolean;
  /** 自定义文字含控制 / 格式字符。 */
  invalidChars: boolean;
  edit(patch: Partial<WatermarkSettings>): void;
  /** 草稿回到已存值。 */
  discard(): void;
  reload(): Promise<void>;
  save(): Promise<void>;
}

function sameSettings(a: WatermarkSettings, b: WatermarkSettings): boolean {
  return (Object.keys(a) as (keyof WatermarkSettings)[]).every((key) => a[key] === b[key]);
}

/** 最新的 adapter(宿主常给内联对象,每次渲染都是新的;不能因此重载、冲掉草稿)。 */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

/** 挂载时加载一次(「重试」再加载);adapter 换了新对象不重载。 */
function useLoadedSettings(adapterRef: { current: SettingsPort }) {
  const [value, setValue] = useState<WatermarkSettings | null>(null);
  const [draft, setDraft] = useState<WatermarkSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const loads = useLatestLoad();
  const reload = useCallback(async () => {
    const round = loads.begin();
    setLoadFailed(false);
    try {
      const loaded = await adapterRef.current.loadSettings();
      if (round.aborted) return;
      setValue(loaded);
      setDraft(loaded);
    } catch {
      if (!round.aborted) setLoadFailed(true);
    }
  }, [adapterRef, loads]);
  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);
  return { value, setValue, draft, setDraft, loadFailed, reload };
}

export function useWatermarkSettingsController(adapter: SettingsPort, savedMessage: string): WatermarkSettingsController {
  const adapterRef = useLatest(adapter);
  const { value, setValue, draft, setDraft, loadFailed, reload } = useLoadedSettings(adapterRef);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<WatermarkSaveError | null>(null);
  const edit = useCallback(
    (patch: Partial<WatermarkSettings>) => {
      setSaveError(null);
      setDraft((current) => (current ? { ...current, ...patch } : current));
    },
    [setDraft],
  );
  const problem = customTextProblem(draft?.customText ?? "");
  const tooLong = problem === "too-long";
  const invalidChars = problem === "invalid-chars";
  const save = useCallback(async () => {
    if (!draft || problem) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await adapterRef.current.saveSettings({ ...draft, customText: draft.customText.trim() });
      setValue(saved);
      setDraft(saved);
      toast.success(savedMessage);
    } catch (error) {
      setSaveError(watermarkSaveError(error));
    } finally {
      setSaving(false);
    }
  }, [adapterRef, draft, problem, savedMessage, setValue, setDraft]);
  const dirty = useMemo(() => Boolean(value && draft && !sameSettings(value, draft)), [value, draft]);
  const discard = useCallback(() => {
    setSaveError(null);
    setDraft(value);
  }, [value, setDraft]);
  return { value, draft, loadFailed, saving, saveError, dirty, tooLong, invalidChars, edit, discard, reload, save };
}
