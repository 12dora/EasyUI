"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import {
  DingTalkH5LoginFailure,
  DingTalkH5OutsideView,
  DingTalkH5PendingView,
  dingTalkH5MessageOf,
  dingTalkH5Retryable,
  type DingTalkH5HeadingLevel,
  type DingTalkH5MessageOf,
} from "./auth-ui-views";
import { isInDingTalk } from "./jsapi";
import { DINGTALK_H5_LABEL_CATALOG, type DingTalkH5Labels } from "./labels";
import {
  ensureDingTalkH5Session,
  peekDingTalkH5Session,
  resetDingTalkH5Session,
  type DingTalkH5AuthAdapter,
  type EnsureDingTalkH5SessionOptions,
} from "./session";

export { DingTalkH5LoginFailure, dingTalkH5MessageOf } from "./auth-ui-views";
export type { DingTalkH5HeadingLevel, DingTalkH5LoginFailureProps, DingTalkH5MessageOf } from "./auth-ui-views";

/**
 * 钉钉 H5 免登界面:身份门(业务页外层)、落地页(工作台 / 工作通知入口)、失败面板。
 *
 * 只给缺省的「免登中 / 失败 / 钉钉外」三种画面,不带任何布局(没有外壳、宽度容器、`main`),宿主自己套;
 * 每种画面都有 `render*` 插槽可整体换掉。后端错误码的文案经 `messageOf` 由宿主映射,库只认 JSAPI 阶段与会话防循环。
 *
 * 首屏:客户端同步判定 —— 钉钉外、或本页会话已成功(`peekDingTalkH5Session`)就直接放行 / 跳转,
 * 只有钉钉内尚未落定时才画「正在登录」。服务端不知道 UA 与令牌,一律先画「正在登录」;水合首帧沿用服务端结果
 * (保证一致),随后立即按客户端判定重画。代价:SSR 页面在钉钉外也会闪一帧「正在登录」;不想要就把门放在仅客户端渲染的段里。
 */

export interface DingTalkH5FailureRenderArgs {
  error: unknown;
  /** 丢弃会话在途结果并重新免登。 */
  retry: () => void;
  /** false = 会话防循环,重试必然再被拒,只该给账号登录。 */
  retryable: boolean;
  /** 已按 `messageOf` → 库文案解析好的说明。 */
  message: string;
}

const noopSubscribe = () => () => undefined;

/** 客户端同步快照;服务端与水合首帧取 `server`。 */
function useClientSnapshot<T>(read: () => T, server: T): T {
  return useSyncExternalStore(noopSubscribe, read, () => server);
}

/** 跑一次异步判定;`retry` 丢弃会话在途结果后重跑。`run` 每次渲染可变,只取最新的,不因引用变化重跑。 */
function useAttempt<T>(run: () => Promise<T>): { outcome: T | null; retry: () => void } {
  const runRef = useRef(run);
  runRef.current = run;
  const [outcome, setOutcome] = useState<{ value: T } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    void runRef.current().then((value) => {
      if (alive) setOutcome({ value });
    });
    return () => {
      alive = false;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    resetDingTalkH5Session();
    setOutcome(null);
    setAttempt((value) => value + 1);
  }, []);
  return { outcome: outcome ? outcome.value : null, retry };
}

interface DingTalkH5SurfaceProps {
  adapter: DingTalkH5AuthAdapter;
  ensureOptions?: EnsureDingTalkH5SessionOptions;
  /** 失败与钉钉外画面的「使用账号登录」;文案都以它为退路,所以必填。 */
  accountLoginHref: string;
  labels?: Partial<DingTalkH5Labels>;
  locale?: UiLocale;
  messageOf?: DingTalkH5MessageOf;
  /** 缺省画面的标题层级,缺省 1。 */
  headingLevel?: DingTalkH5HeadingLevel;
  renderPending?: () => ReactNode;
  renderFailure?: (args: DingTalkH5FailureRenderArgs) => ReactNode;
}

function insideOf(options: EnsureDingTalkH5SessionOptions | undefined): boolean {
  return (options?.isInDingTalk ?? isInDingTalk)();
}

interface SlotArgs {
  props: DingTalkH5SurfaceProps;
  text: DingTalkH5Labels;
  testId: string;
  part: string;
}

function renderPendingSlot({ props, text, testId, part }: SlotArgs): ReactNode {
  if (props.renderPending) return props.renderPending();
  return <DingTalkH5PendingView part={part} testId={testId} headingLevel={props.headingLevel} label={text.signingIn} />;
}

function renderFailureSlot({ props, text, testId }: SlotArgs, error: unknown, retry: () => void): ReactNode {
  const message = dingTalkH5MessageOf(error, text, props.messageOf);
  if (props.renderFailure) return props.renderFailure({ error, retry, retryable: dingTalkH5Retryable(error), message });
  return (
    <DingTalkH5LoginFailure
      error={error}
      onRetry={retry}
      message={message}
      accountLoginHref={props.accountLoginHref}
      labels={text}
      headingLevel={props.headingLevel}
      testId={`${testId}-failed`}
    />
  );
}

export interface DingTalkH5AuthGateProps extends DingTalkH5SurfaceProps {
  children: ReactNode;
  /** 缺省 `dingtalk-h5-auth`;免登中 `-pending`,失败 `-failed`。 */
  testId?: string;
}

/**
 * 业务页外层的会话门:钉钉内先确保会话再挂载 `children`(身份加载);钉钉外直接放行,由常规登录接管。
 * 免登落地页不要再套这层门,用 `DingTalkH5LoginLanding`。
 */
export function DingTalkH5AuthGate(props: DingTalkH5AuthGateProps) {
  const { adapter, ensureOptions, testId = "dingtalk-h5-auth" } = props;
  const text = useDefaultLabels(DINGTALK_H5_LABEL_CATALOG, props.labels, props.locale);
  const settled = useClientSnapshot(() => !insideOf(ensureOptions) || peekDingTalkH5Session() !== null, false);
  const { outcome, retry } = useAttempt(() => ensureDingTalkH5Session(adapter, ensureOptions));
  const slot: SlotArgs = { props, text, testId, part: "dingtalk-h5-gate" };
  if (outcome && !outcome.ok) return renderFailureSlot(slot, outcome.error, retry);
  if (outcome || settled) return <>{props.children}</>;
  return renderPendingSlot(slot);
}

export interface DingTalkH5LoginLandingProps extends DingTalkH5SurfaceProps {
  /** 免登成功后的去向;宿主已做过站内地址校验。 */
  next: string;
  /** 宿主路由的替换跳转(如 `router.replace`)。 */
  replace: (href: string) => void;
  /** 钉钉外是否已有会话;缺省 `adapter.currentToken() !== null`。 */
  hasToken?: () => boolean;
  /** 钉钉外且无会话时的画面。 */
  renderOutside?: () => ReactNode;
  /** 缺省 `dingtalk-h5-login`;`-pending` / `-outside`(账号链接 `-outside-account`)/ `-failed`。 */
  testId?: string;
}

type LandingKind = "done" | "outside";
type LandingOutcome = { kind: LandingKind } | { kind: "failed"; error: unknown };

function settledKind(props: DingTalkH5LoginLandingProps, inside: boolean): LandingKind {
  const hasToken = props.hasToken ? props.hasToken() : props.adapter.currentToken() !== null;
  return inside || hasToken ? "done" : "outside";
}

/** 同步首屏判定:钉钉外按有无会话;钉钉内只有本页会话已成功才算落定。 */
function landingSnapshot(props: DingTalkH5LoginLandingProps): LandingKind | null {
  const inside = insideOf(props.ensureOptions);
  if (inside && peekDingTalkH5Session() === null) return null;
  return settledKind(props, inside);
}

async function settleLanding(props: DingTalkH5LoginLandingProps): Promise<LandingOutcome> {
  const result = await ensureDingTalkH5Session(props.adapter, props.ensureOptions);
  if (!result.ok) return { kind: "failed", error: result.error };
  return { kind: settledKind(props, insideOf(props.ensureOptions)) };
}

/** 成功后跳一次 `next`;`replace` 引用变化不重跳。 */
function useReplaceWhenDone(done: boolean, next: string, replace: (href: string) => void): void {
  const navigate = useRef(replace);
  navigate.current = replace;
  useEffect(() => {
    if (done) navigate.current(next);
  }, [done, next]);
}

/**
 * 免登落地页(如 `/h5/login?next=`):钉钉内免登后 `replace(next)`;钉钉外已有会话同样跳走,
 * 没有会话则提示在钉钉中打开或改用账号登录。
 */
export function DingTalkH5LoginLanding(props: DingTalkH5LoginLandingProps) {
  const { testId = "dingtalk-h5-login" } = props;
  const text = useDefaultLabels(DINGTALK_H5_LABEL_CATALOG, props.labels, props.locale);
  const fast = useClientSnapshot(() => landingSnapshot(props), null);
  const { outcome, retry } = useAttempt(() => settleLanding(props));
  const kind = outcome ? outcome.kind : fast;
  useReplaceWhenDone(kind === "done", props.next, props.replace);
  const slot: SlotArgs = { props, text, testId, part: "dingtalk-h5-landing" };
  if (outcome && outcome.kind === "failed") return renderFailureSlot(slot, outcome.error, retry);
  if (kind !== "outside") return renderPendingSlot(slot); // 免登中,以及成功后等待跳转。
  if (props.renderOutside) return props.renderOutside();
  return <DingTalkH5OutsideView part={slot.part} testId={testId} headingLevel={props.headingLevel} text={text} href={props.accountLoginHref} />;
}
