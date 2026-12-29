"use client";

/**
 * 个人外观的乐观层(`AppearanceProvider` 用):用户改了主题 / 主色 / 模式,页面立刻换,不等写回;按键记版本,
 * 在途时一直盖着,宿主的受控值换了就让位;写回失败只撤回那一次的键。
 */

import { useCallback, useMemo, useRef, useState } from "react";

import { DEFAULT_USER_APPEARANCE, type UserAppearancePreference } from "./types";

/** `AppearanceProvider` 里与个人偏好相关的几个属性。 */
export interface UserPreferenceProps {
  user?: Partial<UserAppearancePreference> | null;
  onUserChange?: (patch: Partial<UserAppearancePreference>) => void | Promise<unknown>;
  saving?: boolean;
}

type UserProp = UserPreferenceProps["user"];

type UserKey = keyof UserAppearancePreference;

/** 一个键的乐观值:`inFlight` 期间一直生效;写回成功后保留到宿主换了受控值为止;失败(且没有更新的改动)撤回。 */
interface OptimisticEntry {
  value: UserAppearancePreference[UserKey];
  version: number;
  inFlight: boolean;
}

interface OptimisticState {
  base: UserProp;
  entries: Partial<Record<UserKey, OptimisticEntry>>;
}

function isLive(state: OptimisticState, entry: OptimisticEntry, user: UserProp): boolean {
  return entry.inFlight || state.base === user;
}

/** 当前还生效的乐观值(受控值换了对象后,已落定的让位,在途的继续盖着)。 */
function liveEntries(state: OptimisticState | null, user: UserProp): OptimisticState["entries"] {
  const live: OptimisticState["entries"] = {};
  if (!state) return live;
  for (const [key, entry] of Object.entries(state.entries) as [UserKey, OptimisticEntry][]) {
    if (isLive(state, entry, user)) live[key] = entry;
  }
  return live;
}

function patchOf(entries: OptimisticState["entries"]): Partial<UserAppearancePreference> | null {
  const pairs = (Object.entries(entries) as [UserKey, OptimisticEntry][]).map(([key, entry]) => [key, entry.value]);
  return pairs.length === 0 ? null : (Object.fromEntries(pairs) as Partial<UserAppearancePreference>);
}

function addPatch(state: OptimisticState | null, user: UserProp, patch: Partial<UserAppearancePreference>, version: number, inFlight: boolean): OptimisticState {
  const entries = liveEntries(state, user);
  for (const [key, value] of Object.entries(patch) as [UserKey, OptimisticEntry["value"] | undefined][]) {
    if (value !== undefined) entries[key] = { value, version, inFlight };
  }
  return { base: user, entries };
}

/** 一次写回落定:成功 → 这一版的键不再算在途;失败 → 撤回这一版的键(之后又改过的键不动)。 */
function settlePatch(state: OptimisticState | null, version: number, ok: boolean): OptimisticState | null {
  if (!state) return null;
  const entries: OptimisticState["entries"] = {};
  for (const [key, entry] of Object.entries(state.entries) as [UserKey, OptimisticEntry][]) {
    if (entry.version !== version) entries[key] = entry;
    else if (ok) entries[key] = { ...entry, inFlight: false };
  }
  return Object.keys(entries).length > 0 ? { base: state.base, entries } : null;
}

function isThenable(value: unknown): value is Promise<unknown> {
  return typeof (value as Promise<unknown> | null | undefined)?.then === "function";
}

/** 个人偏好的乐观值:按键记版本,在途时一直盖着,受控值换了就让位;写回失败只撤回那一次的键。 */
export function useUserPreference(props: UserPreferenceProps, locked: boolean) {
  const { user, onUserChange } = props;
  const [optimistic, setOptimistic] = useState<OptimisticState | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const versionRef = useRef(0);
  const live = useMemo(() => patchOf(liveEntries(optimistic, user)), [optimistic, user]);
  const merged = useMemo<UserAppearancePreference>(() => ({ ...DEFAULT_USER_APPEARANCE, ...user, ...live }), [user, live]);
  const setUser = useCallback((patch: Partial<UserAppearancePreference>) => {
    if (locked) return;
    const version = ++versionRef.current;
    const result = onUserChange?.(patch);
    const inFlight = isThenable(result);
    setOptimistic((current) => addPatch(current, user, patch, version, inFlight));
    if (!inFlight) return;
    setPendingCount((count) => count + 1);
    const settle = (ok: boolean) => {
      setPendingCount((count) => count - 1);
      setOptimistic((current) => settlePatch(current, version, ok));
    };
    result.then(() => settle(true), () => settle(false));
  }, [locked, onUserChange, user]);
  return { user: merged, setUser, saving: props.saving ?? pendingCount > 0 };
}
