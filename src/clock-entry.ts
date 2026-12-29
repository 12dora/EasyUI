/**
 * `@easy-enterprise/ui/clock` 入口:纯函数(服务端可调用)与客户端 Provider / 钩子合在一处导出。
 * clock.tsx 带 "use client",纯函数单独放在 clock-core.ts,服务端经本入口引用时仍是普通函数。
 */
export * from "./clock-core";
export * from "./clock";
