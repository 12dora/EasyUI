/**
 * 钉钉 H5 入口 — JSAPI 免登、会话适配器、「在浏览器打开」。无钉钉 npm 依赖。
 *
 *   import { ensureDingTalkH5Session } from "@easy-enterprise/ui/dingtalk";
 *
 * 本目录只按相对路径引用库内模块(不经 `../index`),不 import `next/*`、antd、tiptap;
 * 根入口与其它入口也绝不引用本目录。
 */

export {
  DINGTALK_JSAPI_SRC,
  DingTalkAuthError,
  getAuthCode,
  isInDingTalk,
  loadDingTalkJsapi,
} from "./jsapi";
export type { DingTalkAuthStage, DingTalkJsApi, GetAuthCodeOptions, LoadDingTalkJsapiOptions } from "./jsapi";
export { dingTalkExternalBrowserHref, openExternalBrowser } from "./open-external";
export {
  DingTalkSessionError,
  createDingTalkProbeCache,
  dingTalkH5EjectOptions,
  ensureDingTalkH5Session,
  peekDingTalkH5Session,
  resetDingTalkH5Session,
} from "./session";
export type {
  DingTalkH5AuthAdapter,
  DingTalkH5Config,
  DingTalkH5EjectConfig,
  DingTalkH5Probe,
  DingTalkH5SessionResult,
  DingTalkH5Token,
  DingTalkProbeCache,
  DingTalkSessionCode,
  EnsureDingTalkH5SessionOptions,
} from "./session";
export { DINGTALK_H5_LABEL_CATALOG } from "./labels";
export type { DingTalkH5Labels } from "./labels";
export { DingTalkH5AuthGate, DingTalkH5LoginFailure, DingTalkH5LoginLanding, dingTalkH5MessageOf } from "./auth-ui";
export type {
  DingTalkH5AuthGateProps,
  DingTalkH5FailureRenderArgs,
  DingTalkH5HeadingLevel,
  DingTalkH5LoginFailureProps,
  DingTalkH5LoginLandingProps,
  DingTalkH5MessageOf,
} from "./auth-ui";
