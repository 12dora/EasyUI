"use client";

/**
 * `SiteWatermark`:`useSiteWatermark` + `EasyWatermark`,宿主外壳一行挂上站点水印(入口 `@easy-enterprise/ui/watermark/react`)。
 * 读取期间子树不等水印(内网按「两项都关」渲染,外网见下)。打印页要把 `settled` 计入 `ready` 时,直接用 `useSiteWatermark` + `EasyWatermark`。
 * 明水印是否显示由设置决定:`visibleEnabled && (visibleScope === "all" || 外网)`(`scopedWatermarkSettings`);内容行、样式与隐水印始终照设置。
 * 外网 = `publicZone` 属性,缺省取 `usePublicZone()`(`PublicZoneProvider`);不用该 Provider 的宿主自己传。
 * 外网读取期间 / 读取失败(`settingsLoaded` 为 false)用 `PLATFORM_DEFAULT_WATERMARK_SETTINGS` 兜底,保证外网不裸奔;内网仍按两项都关渲染。
 */
import { useMemo, type ReactNode } from "react";

import { usePublicZone } from "../public-zone/context";

import type { WatermarkAdapter } from "./adapter";
import { EasyWatermark } from "./easy-watermark";
import { normalizeLegacyWatermarkSettings } from "./adapter";
import { scopedWatermarkSettings } from "./scope";
import { PLATFORM_DEFAULT_WATERMARK_SETTINGS, type WatermarkBinding, type WatermarkIdentity } from "./types";
import { useSiteWatermark } from "./use-site-watermark";

export interface SiteWatermarkProps extends Pick<WatermarkBinding, "onTamper" | "onLayerError"> {
  /** 稳定的数据口实例(模块顶层建一次,与设置卡片共用)。 */
  adapter: WatermarkAdapter;
  /** 当前账号的稳定键;`null` = 身份未落定(不取数,只渲染包裹层)。 */
  accountKey: string | null;
  /** 水印里露出的身份:`/auth/me` 的 `name` / `username` / `employeeNumber`。 */
  identity: WatermarkIdentity;
  /** 包裹层的额外类(外壳根节点是 `h-dvh` 时给 `h-full`)。 */
  className?: string;
  /** 当前是否外网;缺省取 `usePublicZone()`。显式传入优先(没挂 `PublicZoneProvider` 的宿主在这里给自己的区域判断)。区域还没取到时宿主传 `false`(按内网渲染),是否先按外网处理由宿主决定。 */
  publicZone?: boolean;
  /** 是否挂隐水印;打印纸面给 `false`。缺省 true。 */
  invisible?: boolean;
  /** 包裹层 `data-test-id`;明水印覆盖层为 `${testId}-visible`。 */
  testId?: string;
  children: ReactNode;
}

export function SiteWatermark({ adapter, accountKey, identity, publicZone: publicZoneProp, className, invisible, onTamper, onLayerError, testId, children }: SiteWatermarkProps) {
  const { settings, settingsLoaded, session, onNeedSession } = useSiteWatermark({ adapter, accountKey });
  const contextZone = usePublicZone();
  const publicZone = publicZoneProp ?? contextZone;
  const effective = useMemo(
    () => scopedWatermarkSettings(normalizeLegacyWatermarkSettings(publicZone && !settingsLoaded ? PLATFORM_DEFAULT_WATERMARK_SETTINGS : settings), publicZone),
    [publicZone, settingsLoaded, settings],
  );
  return (
    <EasyWatermark
      settings={effective}
      identity={identity}
      session={session}
      onNeedSession={onNeedSession}
      onTamper={onTamper}
      onLayerError={onLayerError}
      invisible={invisible}
      className={className}
      testId={testId}
    >
      {children}
    </EasyWatermark>
  );
}
