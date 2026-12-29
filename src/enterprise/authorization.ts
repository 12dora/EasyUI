/**
 * `@easy-enterprise/ui/enterprise/authorization` — 依赖 antd(HairlineGrid)的授权工作台与访问设置面。
 * 根入口 / `./enterprise` 不再带 antd:要用这三个组件,从本入口引入;它们的类型仍可从根入口取。
 */
export * from "./authorization-workspace";
export { normalizeEnterpriseManifest } from "./authorization-manifest";
export * from "./access-settings-surface";
