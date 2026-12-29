/**
 * `@easy-enterprise/ui/enterprise/labels` —— 企业面文案目录(纯数据 + 组装函数),不加载任何界面组件。
 *
 * 宿主的文案层(如 `lib/messages.ts`)只要 `createEnterpriseLabelCatalog` 时从这里引入;
 * `@easy-enterprise/ui/enterprise` 同名再导出,但会连带登录 / 安全 / 目录等整片界面。
 */

export * from "./label-catalog";
export { APPEARANCE_THEME_LABEL_CATALOG, type EnterpriseAppearanceThemeLabels } from "./appearance/appearance-theme-labels";
