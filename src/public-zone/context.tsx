"use client";

/**
 * 外网模式的上下文:宿主按 `GET /api/v1/zone`(或 `/auth/me.zone`)挂一层 `PublicZoneProvider`,
 * 库内组件经 `usePublicZone()` 自己收起下载 / 导出;`SiteWatermark` 据它与设置里的明水印「显示范围」决定明水印是否显示。没挂 Provider 时恒为 false,行为与以前完全相同。
 *
 * 本文件只依赖 React,库内任意入口(upload、export-ui、watermark、primitives、dingtalk、enterprise)都可直接引用。
 */
import { createContext, useContext, type ReactNode } from "react";

/** 请求所在网络区域:`public` = 外网(公司网络之外),`internal` = 公司网络。 */
export type PublicZone = "public" | "internal";

const PublicZoneContext = createContext<boolean>(false);

export interface PublicZoneProviderProps {
  /** 当前区域;`null` / `undefined`(还没读到)按 `internal` 处理 —— 外网限制以服务端拒绝为准,前端只是不给入口。 */
  zone: PublicZone | null | undefined;
  children: ReactNode;
}

export function PublicZoneProvider({ zone, children }: PublicZoneProviderProps) {
  return <PublicZoneContext.Provider value={zone === "public"}>{children}</PublicZoneContext.Provider>;
}

/** 是否处在外网模式;没挂 `PublicZoneProvider` 时为 false。 */
export function usePublicZone(): boolean {
  return useContext(PublicZoneContext);
}
