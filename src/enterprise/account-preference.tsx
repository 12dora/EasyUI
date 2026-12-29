"use client";

/**
 * 账户偏好(表格行高 + 表单行距 + 个人外观)的宿主接线,一次挂好 `TableDensityProvider`、`RowSpacingProvider`
 * 与带个人偏好的 `AppearanceProvider`(全站外观取自通用设置,`generalSettings` + 通用设置更新事件,实时生效)。
 *
 * 档位是**账号偏好**,不是浏览器本地设置:值随身份(`/auth/session` 的 `preferences`)到,改档走宿主的
 * `save`(通常是 `PATCH /auth/preferences`,只送改动的那个键)。写回是乐观的:点下去立刻换档,失败回滚到
 * 身份里的值并提示;成功后经 `onSaved` 把新档位写回身份快照 —— 不然下一次身份复查落地时,还没刷新的旧偏好
 * 会把刚改的档位顶回去。`createEnterpriseShellSession` 返回的同名组件已绑好 `generation` / `onSaved`。
 * 个人外观三项同样一次只送一个键(`{ theme }` / `{ accent }` / `{ colorScheme }`)。
 * 「万/亿换算显示」(`amountScale`)与「重量换算显示」(`weightScale`)同样一键一送、各存各的;身份里没有这个键(老后端)时挂成「开、不可设置」。
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppearanceProvider } from "../appearance/appearance-provider";
import { siteAppearanceFromSettings } from "../appearance/resolve";
import { isAccentId, isColorScheme, isThemeId, type SiteAppearanceSettings, type UserAppearancePreference } from "../appearance/types";
import { resolveUiLocale } from "../label-locale";
import { AmountScaleProvider, DEFAULT_AMOUNT_SCALE } from "../amount-scale";
import { DEFAULT_WEIGHT_SCALE, WeightScaleProvider } from "../weight-scale";
import { RowSpacingProvider } from "../row-spacing";
import { TableDensityProvider } from "../table/table-density";
import { toast } from "../toast";
import { useUiLocale } from "../ui-locale";
import { ENTERPRISE_GENERAL_UPDATED_EVENT } from "./general-settings-store";
import type { EnterpriseGeneralSettingsValue } from "./general-settings-surface";
import { resolvePreference, type PendingPreference } from "./shell-session/preference-pending";
import { SHELL_SESSION_LABEL_CATALOG } from "./shell-session/session-labels";
import type { EnterpriseAccountPreferenceKey, EnterpriseAccountPreferences } from "./shell-session/types";

export interface AccountPreferenceSaveTarget {
  locale: string;
  accountId: string;
  generation: number;
}

export interface AccountPreferenceProviderProps {
  /** 当前身份:账号 id + 账户偏好。对象引用变了即视为刷新过(完成的乐观值让位给它)。 */
  identity: { accountId: string } & EnterpriseAccountPreferences;
  /**
   * 通用设置(通常是外壳里 `useEnterpriseGeneralSettings` 的 `settings`):其中的 `appearance*` 字段是全站外观。
   * - `null` / 不给 = 还没加载(`siteAppearanceFromSettings` 同样返回 `undefined`):沿用外层 `AppearanceProvider`
   *   (`EasyUIProvider appearance`)的全站外观;外层也不知道时不写 `<html>` / cookie(首屏引导脚本按 cookie 画的保持不动),
   *   等设置到了再生效。
   * - 已加载但没有外观字段(老后端)= 全站外观缺省(或外层给的)。
   * 宿主有服务端下发的设置时建议传 `cached ?? initialGeneralSettings`。通用设置更新事件(管理员保存后)到达时立即换上。
   */
  generalSettings?: EnterpriseGeneralSettingsValue | null;
  /**
   * `identity` 里的账户偏好(含个人外观三项)还没确认(新标签页里 `/auth/session` 未落定,三项只是缺省值),缺省 `false`。
   * 为真时个人外观按未知处理 —— 不写 `<html>` / cookie,沿用 cookie 里的外观,确认后再生效(首屏不再「深 → 浅 → 深」)。
   * 与 `AppearanceProvider` 的 `userPending` 同义。`createEnterpriseShellSession` 返回的同名组件已按身份存储的记录绑好,宿主不必传。
   */
  userPending?: boolean;
  /** 写回;返回服务端确认后的账户偏好(失败请 reject)。每次只含一个键。 */
  save: (patch: Partial<EnterpriseAccountPreferences>) => Promise<EnterpriseAccountPreferences>;
  /** 偏好作用域的语言(换语言时乐观值作废),也决定默认提示语言;缺省取 `UiLocaleProvider`。 */
  locale?: string;
  /** 会话代数:换人 / 登出时变化,在途写回的结果随之作废。缺省 0。 */
  generation?: number;
  /** 写回成功:把确认值补进身份快照。 */
  onSaved?: (target: AccountPreferenceSaveTarget, key: EnterpriseAccountPreferenceKey, value: EnterpriseAccountPreferences[EnterpriseAccountPreferenceKey]) => void;
  /** 写回失败;缺省 toast 一句「外观设置保存失败，请重试」(按键去重)。 */
  onError?: (key: EnterpriseAccountPreferenceKey, cause: unknown) => void;
  labels?: { preferenceSaveFailed?: string };
  children: ReactNode;
}

interface PreferenceScope<K extends EnterpriseAccountPreferenceKey> {
  key: K;
  props: AccountPreferenceProviderProps;
  locale: string;
  generation: number;
  onError: (key: EnterpriseAccountPreferenceKey, cause: unknown) => void;
}

interface PreferenceLifecycle<V> {
  active: boolean;
  generation: number;
  /** 在途期间又改了:只记最后一次,在途请求落定后补发一次(后写胜)。 */
  queued: { value: V } | null;
  /** 当前这一轮写回(含补发)的 Promise;同一轮里的调用方共用它。 */
  drain: Promise<void> | null;
}

interface DrainHandlers<V> {
  send: (value: V) => Promise<V>;
  confirm: (value: V) => void;
  fail: (cause: unknown) => void;
}

/**
 * 依次发送排队的值,直到没有新的改动:中间某次失败但后面还有排队值时继续发(后写胜),只有最后一次的结果落地。
 * 生命周期失效(换人 / 换语言 / 换会话代数)后结果一律丢弃。从不 reject。
 */
async function drainPreference<V>(current: PreferenceLifecycle<V>, handlers: DrainHandlers<V>): Promise<void> {
  try {
    while (current.queued && current.active) {
      const { value } = current.queued;
      current.queued = null;
      try {
        const confirmed = await handlers.send(value);
        if (current.active && !current.queued) handlers.confirm(confirmed);
      } catch (cause) {
        if (current.active && !current.queued) handlers.fail(cause);
      }
    }
  } finally {
    current.drain = null;
  }
}

/** 一份偏好一路写回:同一时刻只有一个在途请求,在途时的新改动排队、落定后补发最后一次;身份、语言、会话代数变了,上一轮的结果不再落地。 */
function usePreference<K extends EnterpriseAccountPreferenceKey>({ key, props, locale, generation, onError }: PreferenceScope<K>) {
  type V = EnterpriseAccountPreferences[K];
  const { identity, save, onSaved } = props;
  const [pending, setPending] = useState<PendingPreference<V> | null>(null);
  const currentIdentity = useRef(identity);
  const lifecycle = useRef<PreferenceLifecycle<V>>({ active: true, generation, queued: null, drain: null });
  useEffect(() => { currentIdentity.current = identity; }, [identity]);
  useEffect(() => {
    const current: PreferenceLifecycle<V> = { active: true, generation, queued: null, drain: null };
    lifecycle.current = current;
    return () => { current.active = false; };
  }, [identity.accountId, locale, generation]);

  const change = useCallback((next: V): Promise<void> => {
    const current = lifecycle.current;
    if (!current.active) return Promise.resolve();
    const base = { accountId: identity.accountId, locale, generation: current.generation };
    setPending({ ...base, identity, value: next, saving: true });
    current.queued = { value: next };
    if (current.drain) return current.drain;
    current.drain = drainPreference(current, {
      send: async (value) => {
        const confirmed = await save({ [key]: value } as Partial<EnterpriseAccountPreferences>);
        // 老后端不认识的键不会出现在答复里:沿用刚送出的值,别让它变回「跟随全站」。
        return confirmed[key] === undefined ? value : confirmed[key];
      },
      confirm: (value) => {
        setPending({ ...base, identity: currentIdentity.current, value, saving: false });
        onSaved?.(base, key, value);
      },
      fail: (cause) => {
        setPending(null);
        onError(key, cause);
      },
    });
    return current.drain;
  }, [identity, locale, key, save, onSaved, onError]);

  const resolved = resolvePreference(pending, { identity, accountId: identity.accountId, locale, generation, stored: identity[key] as V });
  return { ...resolved, change };
}

/**
 * 通用设置 → 全站外观:跟着 `generalSettings` 走,更新事件先到时先用事件里的值,直到 `generalSettings` 换了对象。
 * 取值规则只有一条,即 `siteAppearanceFromSettings`:`undefined` = 还没加载(`AppearanceProvider` 沿用外层 / 不写 DOM);
 * `null` = 已加载但没有外观字段(缺省)。
 */
function useGeneralSiteAppearance(settings: EnterpriseGeneralSettingsValue | null | undefined): SiteAppearanceSettings | null | undefined {
  const fromProp = useMemo(() => siteAppearanceFromSettings(settings), [settings]);
  const settingsRef = useRef(settings);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  const [announced, setAnnounced] = useState<{ base: unknown; site: SiteAppearanceSettings | null | undefined } | null>(null);
  useEffect(() => {
    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<EnterpriseGeneralSettingsValue | undefined>).detail;
      if (detail) setAnnounced({ base: settingsRef.current, site: siteAppearanceFromSettings(detail) });
    };
    window.addEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, onUpdated);
  }, []);
  return announced && announced.base === settings ? announced.site : fromProp;
}

type AppearanceKey = "theme" | "accent" | "colorScheme";
const APPEARANCE_KEYS: readonly AppearanceKey[] = ["theme", "accent", "colorScheme"];

function toUserAppearance(theme: unknown, accent: unknown, colorScheme: unknown): UserAppearancePreference {
  return {
    theme: isThemeId(theme) ? theme : "site",
    accent: accent === null || isAccentId(accent) ? accent : "site",
    colorScheme: isColorScheme(colorScheme) ? colorScheme : "site",
  };
}

/** 个人外观三项:各走一路乐观写回(一次 PATCH 一个键),合成 `AppearanceProvider` 要的受控值。 */
function useAccountAppearance(scope: Omit<PreferenceScope<AppearanceKey>, "key">) {
  const theme = usePreference({ ...scope, key: "theme" });
  const accent = usePreference({ ...scope, key: "accent" });
  const colorScheme = usePreference({ ...scope, key: "colorScheme" });
  const user = useMemo(() => toUserAppearance(theme.value, accent.value, colorScheme.value), [theme.value, accent.value, colorScheme.value]);
  const changes = { theme: theme.change, accent: accent.change, colorScheme: colorScheme.change };
  const changesRef = useRef(changes);
  useEffect(() => { changesRef.current = changes; });
  const onUserChange = useCallback(async (patch: Partial<UserAppearancePreference>) => {
    const keys = APPEARANCE_KEYS.filter((key) => patch[key] !== undefined);
    await Promise.all(keys.map((key) => (changesRef.current[key] as (next: unknown) => Promise<void>)(patch[key])));
  }, []);
  return { user, onUserChange, saving: theme.saving || accent.saving || colorScheme.saving };
}

/** 挂在外壳上一次;下面所有表格、表单与「外观」设置页读同一份档位。 */
export function AccountPreferenceProvider(props: AccountPreferenceProviderProps) {
  const uiLocale = resolveUiLocale(props.locale, useUiLocale());
  const locale = props.locale ?? uiLocale;
  const generation = props.generation ?? 0;
  const message = props.labels?.preferenceSaveFailed ?? SHELL_SESSION_LABEL_CATALOG[uiLocale].preferenceSaveFailed;
  const hostOnError = props.onError;
  const onError = useCallback((key: EnterpriseAccountPreferenceKey, cause: unknown) => {
    if (hostOnError) hostOnError(key, cause);
    else toast.error(message, { id: `account-preference-${key}` });
  }, [hostOnError, message]);
  const density = usePreference({ key: "tableDensity", props, locale, generation, onError });
  const spacing = usePreference({ key: "rowSpacing", props, locale, generation, onError });
  const amountScale = usePreference({ key: "amountScale", props, locale, generation, onError });
  const weightScale = usePreference({ key: "weightScale", props, locale, generation, onError });
  const appearance = useAccountAppearance({ props, locale, generation, onError });
  const site = useGeneralSiteAppearance(props.generalSettings);
  return (
    <TableDensityProvider value={density.value} saving={density.saving} onChange={density.change}>
      <RowSpacingProvider value={spacing.value} saving={spacing.saving} onChange={spacing.change}>
        <AmountScaleProvider value={typeof amountScale.value === "boolean" ? amountScale.value : DEFAULT_AMOUNT_SCALE} available={typeof amountScale.value === "boolean"} saving={amountScale.saving} onChange={amountScale.change}>
          <WeightScaleProvider value={typeof weightScale.value === "boolean" ? weightScale.value : DEFAULT_WEIGHT_SCALE} available={typeof weightScale.value === "boolean"} saving={weightScale.saving} onChange={weightScale.change}>
            <AppearanceProvider site={site} userPending={props.userPending} user={appearance.user} onUserChange={appearance.onUserChange} saving={appearance.saving}>
              {props.children}
            </AppearanceProvider>
          </WeightScaleProvider>
        </AmountScaleProvider>
      </RowSpacingProvider>
    </TableDensityProvider>
  );
}
