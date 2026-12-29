"use client";

/**
 * `useSiteWatermark`:外壳挂站点水印要的设置 + 会话载荷(入口 `@easy-enterprise/ui/watermark/react`)。
 *
 * - 身份落定(`accountKey` 非空)后设置与会话各取一次,互不牵连;换账号先回到「两项都关 / 无载荷」再重取,
 *   上一位账号迟到的响应一律丢弃,不会把别人的载荷挂到新账号头上。
 * - 设置读不到 → 两项都关(水印只是威慑与追溯,绝不因它挡住页面);会话读不到 → 沿用手里那份(首次为 `null`)。
 *   `settingsLoaded` 区分「读到了真实设置」与「读取中 / 读取失败的缺省值」:`SiteWatermark` 据此在外网用平台缺省兜底。
 * - 订阅 `adapter.subscribe`:管理员保存后即时换上新设置;不重取会话(`EasyWatermark` 在隐水印打开时自己要载荷)。
 * - `onNeedSession` 重取会话,失败保留旧的;并发重取只认最后发出的那次。
 * - `adapter` 须是稳定实例(模块顶层建一次):它变了按换账号处理(清空、重新取数并重新订阅)。
 * - 回到先前的账号(A→B→A、登出再登入)同样从空开始重取,不拿旧值冒充、`settled` 也重新等。
 */
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

import type { WatermarkAdapter } from "./adapter";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkSession, type WatermarkSettings } from "./types";

export interface UseSiteWatermarkOptions {
  adapter: WatermarkAdapter;
  /** 当前账号的稳定键(如用户 id);`null` = 身份未落定,不取数、两项都关。 */
  accountKey: string | null;
}

export interface SiteWatermarkState {
  /** 当前账号的设置;读取中 / 读取失败为 `DEFAULT_WATERMARK_SETTINGS`(两项都关)。 */
  settings: WatermarkSettings;
  /** 本轮已拿到真实设置:首次读取成功,或已收到保存推送。读取中与读取失败都是 false;换账号 / 换数据口后重新等。 */
  settingsLoaded: boolean;
  session: WatermarkSession | null;
  /** 当前账号的设置与会话两次读取都已结束(成功或失败);打印页据此推迟 `ready`。 */
  settled: boolean;
  /** 交给 `EasyWatermark onNeedSession`:重取会话,失败保留旧的。 */
  onNeedSession: () => void;
}

/**
 * 一轮读取的结果。「轮」= 一组 (`adapter`, `accountKey`):任一变化(含 A→B→A、登出再登入)都开新一轮,
 * 新一轮从空开始;别的轮的值既不显示,也不会挡住本轮的读取。`settings` 为 null = 还没取到(按关处理)。
 */
interface RoundWatermark {
  round: number;
  settings: WatermarkSettings | null;
  session: WatermarkSession | null;
  /** 本轮已收到保存推送:迟到的首次读取不盖掉它。 */
  pushed: boolean;
  settingsDone: boolean;
  sessionDone: boolean;
}

type SetRoundState = Dispatch<SetStateAction<RoundWatermark | null>>;
type RoundPatch = (current: RoundWatermark) => Partial<RoundWatermark>;

function emptyRound(round: number): RoundWatermark {
  return { round, settings: null, session: null, pushed: false, settingsDone: false, sessionDone: false };
}

/** 只改第 `round` 轮那份;更早一轮迟到的响应直接丢弃,更晚一轮(或还没有)从空的一份开始。 */
function patchRound(setState: SetRoundState, round: number, patch: RoundPatch): void {
  setState((previous) => {
    if (previous && previous.round > round) return previous;
    const base = previous?.round === round ? previous : emptyRound(round);
    return { ...base, ...patch(base) };
  });
}

/** 会话请求的发出序号与已采纳的(轮次, 序号):同一轮并发时旧请求后到不覆盖新结果;旧一轮的响应不占新一轮的位。 */
interface SessionSequence {
  issued: number;
  appliedRound: number;
  applied: number;
}

function takeSession(sequence: SessionSequence, round: number, seq: number): boolean {
  if (round < sequence.appliedRound || (round === sequence.appliedRound && seq <= sequence.applied)) return false;
  sequence.appliedRound = round;
  sequence.applied = seq;
  return true;
}

function requestSession(adapter: WatermarkAdapter, round: number, sequence: SessionSequence, setState: SetRoundState): void {
  const seq = ++sequence.issued;
  adapter.loadSession().then(
    (session) => {
      if (takeSession(sequence, round, seq)) patchRound(setState, round, () => ({ session, sessionDone: true }));
    },
    // 失败沿用手里那份:下一个整分会再取,水印层不因一次网络抖动消失
    () => patchRound(setState, round, () => ({ sessionDone: true })),
  );
}

function requestSettings(adapter: WatermarkAdapter, round: number, setState: SetRoundState): void {
  adapter.loadSettings().then(
    (settings) => {
      // 本轮读取期间已收到保存推送的话,推送的值更新,不被这次读取盖掉
      patchRound(setState, round, (current) => (current.pushed ? { settingsDone: true } : { settings, settingsDone: true }));
    },
    // 读不到:settings 保持 null(按缺省关闭渲染,`settingsLoaded` 为 false)
    () => patchRound(setState, round, () => ({ settingsDone: true })),
  );
}

interface RoundKey {
  id: number;
  adapter: WatermarkAdapter;
  accountKey: string | null;
}

/** 当前轮次:`adapter` / `accountKey` 变了就在渲染期开新一轮(React「据上次渲染调整状态」写法),同一次渲染里旧值就不再露出。 */
function useRound(adapter: WatermarkAdapter, accountKey: string | null): RoundKey {
  const [round, setRound] = useState<RoundKey>({ id: 0, adapter, accountKey });
  if (round.adapter === adapter && round.accountKey === accountKey) return round;
  const next = { id: round.id + 1, adapter, accountKey };
  setRound(next);
  return next;
}

/** 本轮读取结果 → 对外状态(没有本轮结果时按「两项都关 / 无载荷 / 未落定」)。 */
function deriveState(current: RoundWatermark | null): Omit<SiteWatermarkState, "onNeedSession"> {
  return {
    settings: current?.settings ?? DEFAULT_WATERMARK_SETTINGS,
    settingsLoaded: Boolean(current?.settings),
    session: current?.session ?? null,
    settled: Boolean(current?.settingsDone && current.sessionDone),
  };
}

export function useSiteWatermark({ adapter, accountKey }: UseSiteWatermarkOptions): SiteWatermarkState {
  const round = useRound(adapter, accountKey);
  const [state, setState] = useState<RoundWatermark | null>(null);
  const sequence = useRef<SessionSequence>({ issued: 0, appliedRound: 0, applied: 0 });
  const roundId = round.id;

  useEffect(() => {
    if (accountKey === null) return;
    requestSettings(adapter, roundId, setState);
    requestSession(adapter, roundId, sequence.current, setState);
    return adapter.subscribe((settings) => patchRound(setState, roundId, () => ({ settings, pushed: true })));
  }, [adapter, accountKey, roundId]);

  const onNeedSession = useCallback(() => {
    if (accountKey !== null) requestSession(adapter, roundId, sequence.current, setState);
  }, [adapter, accountKey, roundId]);

  const current = accountKey !== null && state?.round === roundId ? state : null;
  return { ...deriveState(current), onNeedSession };
}
