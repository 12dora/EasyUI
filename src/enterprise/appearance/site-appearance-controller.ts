"use client";

/**
 * 「全站外观」卡片的数据口:读通用设置,改一项就**紧接着 PUT 之前**再读一份最新值,把改动合进去整份 PUT
 * (页面开着期间别人改的品牌字段不会被旧值盖掉);成功后 `primeEnterpriseGeneralSettings`,外壳立刻生效。
 *
 * - 乐观:改动先进 `pending`,界面马上显示新值;失败撤回并 toast。
 * - 各控件各自的保存中:`savingFields` 是还在途的字段。
 * - 写回串行排队:两次改动不会各自读到旧值、后一次把前一次盖回去。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "../../toast";
import type { EnterpriseGeneralSettingsAdapter, EnterpriseGeneralSettingsValue } from "../general-settings-surface";
import { primeEnterpriseGeneralSettings } from "../general-settings-store";
import { useLatestLoad } from "../../primitives/use-latest-load";

export type SiteAppearanceField = "appearanceTheme" | "appearanceAccent" | "appearanceColorScheme" | "appearanceLocked" | "showFooter";
export type SiteAppearancePatch = Partial<Pick<EnterpriseGeneralSettingsValue, SiteAppearanceField>>;

export interface SiteAppearanceController {
  /** 已存的值(未加载 / 加载失败为 null)。 */
  value: EnterpriseGeneralSettingsValue | null;
  /** 已存值 + 在途改动,界面显示用。 */
  display: EnterpriseGeneralSettingsValue | null;
  loadFailed: boolean;
  savingFields: ReadonlySet<SiteAppearanceField>;
  reload(): Promise<void>;
  save(patch: SiteAppearancePatch): void;
}

export interface SiteAppearanceMessages {
  globalSaved: string;
  globalSaveFailed: string;
}

/** 在途改动里去掉这次已落定(值没再被改过)的字段。 */
function settle(pending: SiteAppearancePatch, patch: SiteAppearancePatch): SiteAppearancePatch {
  const next: SiteAppearancePatch = { ...pending };
  for (const key of Object.keys(patch) as SiteAppearanceField[]) {
    if (next[key] === patch[key]) delete next[key];
  }
  return next;
}

function useInitialRead(adapter: EnterpriseGeneralSettingsAdapter) {
  const [value, setValue] = useState<EnterpriseGeneralSettingsValue | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const loads = useLatestLoad();
  const reload = useCallback(async () => {
    const round = loads.begin();
    setLoadFailed(false);
    try {
      const loaded = await adapter.load();
      if (!round.aborted) setValue(loaded);
    } catch {
      if (!round.aborted) setLoadFailed(true);
    }
  }, [adapter, loads]);
  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);
  return { value, setValue, loadFailed, reload };
}

/** 卸载后为 false:排队中的改动不再发出,在途那次也不再动界面。 */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}

export function useSiteAppearanceController(
  adapter: EnterpriseGeneralSettingsAdapter,
  messages: SiteAppearanceMessages,
): SiteAppearanceController {
  const { value, setValue, loadFailed, reload } = useInitialRead(adapter);
  const [pending, setPending] = useState<SiteAppearancePatch>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useAlive();
  const { globalSaved, globalSaveFailed } = messages;
  const run = useCallback(
    async (patch: SiteAppearancePatch) => {
      try {
        // 先重读再 PUT:请求体是整份通用设置,页面打开时那份可能早于别的管理员改的标题 / Logo。
        const fresh = await adapter.load();
        if (!alive.current) return;
        const saved = await adapter.save({ ...fresh, ...patch });
        // 服务端已存下:共享缓存照常更新,只是页面已走,不再 setValue / 弹提示。
        primeEnterpriseGeneralSettings(saved);
        adapter.onSaved?.(saved);
        if (!alive.current) return;
        setValue(saved);
        toast.success(globalSaved);
      } catch {
        if (alive.current) toast.error(globalSaveFailed);
      } finally {
        if (alive.current) setPending((current) => settle(current, patch));
      }
    },
    [adapter, alive, globalSaved, globalSaveFailed, setValue],
  );
  const save = useCallback(
    (patch: SiteAppearancePatch) => {
      if (!value) return;
      setPending((current) => ({ ...current, ...patch }));
      queue.current = queue.current.then(() => (alive.current ? run(patch) : undefined));
    },
    [alive, run, value],
  );
  const display = useMemo(() => (value ? { ...value, ...pending } : null), [value, pending]);
  const savingFields = useMemo(() => new Set(Object.keys(pending) as SiteAppearanceField[]), [pending]);
  return { value, display, loadFailed, savingFields, reload, save };
}
