/**
 * EasyUI URL state + locale links — 地址栏状态与带语言前缀的链接。
 *
 *   import { useUrlState, urlParam, localeHref } from "@easy-enterprise/ui/url";
 *
 * 与路由完全解耦:`useUrlState` 吃一个 `HistoryAdapter`(Next 里约 12 行的适配器,
 * 见 `use-url-state.ts` 顶部注释),传 `null` 则只存组件状态。纯函数部分
 * (`parseUrlState` / `mergeUrlState` / `localeHref` …)不含 React,服务端可直接用。
 */

export {
  urlParam,
  parseUrlState,
  mergeUrlState,
  urlStateHref,
  type HistoryAdapter,
  type UrlParam,
  type UrlStateOptions,
  type UrlStateSchema,
} from "./url-state";

export { useUrlState, type UrlStateControls, type UrlStatePatch } from "./use-url-state";

export {
  localeHref,
  stripLocale,
  switchLocaleHref,
  createLocaleHref,
  type LocaleHrefOptions,
} from "./locale-href";
