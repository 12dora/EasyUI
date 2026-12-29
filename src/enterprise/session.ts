/**
 * `@easy-enterprise/ui/enterprise/session` —— 外壳会话(`createEnterpriseShellSession`、身份快照与加载、改密门、通知已读同步、
 * 纯规则与类型)和身份标签解析(`resolveEnterpriseIdentityLabel`),不加载登录 / 设置 / 目录等界面组件。
 *
 * 宿主的会话层(如 `lib/shell-session.ts`、`lib/shell-adapter.ts`)从这里引入;`@easy-enterprise/ui/enterprise` 同名再导出。
 */

export * from "./shell-session";
export * from "./identity-label";
