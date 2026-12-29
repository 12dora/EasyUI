/** `@easy-enterprise/ui/demo` — 演示层:接口服务 / 夹具工具 / 演示身份(纯函数)与角色切换(React)。 */
export { isDemoMode } from "./mode";
export {
  createDemoServer,
  demoResponse,
  DemoHttpError,
  type DemoContext,
  type DemoHandler,
  type DemoLatency,
  type DemoMethod,
  type DemoNotFound,
  type DemoResult,
  type DemoRoute,
  type DemoServer,
  type DemoServerOptions,
} from "./server";
export {
  DEMO_FIXTURE_MARKER,
  atDaysAgo,
  daysAgo,
  matchesKeyword,
  multi,
  paginate,
  pick,
  seeded,
  sequence,
  sortRows,
  type DemoPage,
  type PaginateOptions,
} from "./data-kit";
export {
  playwrightRoute,
  type PlaywrightFulfillOptions,
  type PlaywrightRequestLike,
  type PlaywrightRouteLike,
  type PlaywrightRouteOptions,
} from "./playwright";
export { createDemoIdentity, type DemoIdentity, type DemoRoleInfo } from "./identity";
export { createDemoStore, type DemoStore, type DemoStoreOptions, type DemoStoreSessionPersist } from "./store";
export { DemoRoleSwitch, useDemoRole, type DemoRoleSwitchProps } from "./demo-role-switch";
export { DEMO_ROLE_SWITCH_LABEL_CATALOG, type DemoRoleSwitchLabels } from "./demo-role-switch-labels";
export { useCrossTabDemoRole, type CrossTabDemoRoleOptions } from "./use-cross-tab-demo-role";
