/**
 * `@easy-enterprise/ui/usage` —— 页面级前台停留采集(运营数据)。轻入口:只依赖 React,不碰 antd / motion。
 * 宿主在外壳旁挂一行 `useUsageBeacon({ pathKey: pathname, token: authToken })`;上报
 * `POST /api/v1/usage/page-views`,见 docs/USAGE.md。
 */
export { normalizeUsagePath, USAGE_PATH_MAX } from "./normalize-path";
export {
  USAGE_BATCH_MAX_BYTES,
  USAGE_BATCH_MAX_VIEWS,
  USAGE_DEFAULT_ENDPOINT,
  USAGE_DEFAULT_HEARTBEAT_MS,
  USAGE_DEFAULT_MIN_VISIBLE_MS,
  createUsageTracker,
  isoWithOffset,
  splitUsageBatches,
} from "./tracker";
export type { UsageTracker, UsageTrackerDeps, UsageTrackerEnv } from "./tracker";
export { createUsageTransport } from "./transport";
export type { UsageClient, UsagePayload, UsageSendRequest, UsageTransport, UsageTransportEnv, UsageView } from "./transport";
export { useUsageBeacon } from "./use-usage-beacon";
export type { UsageBeaconOptions } from "./use-usage-beacon";
