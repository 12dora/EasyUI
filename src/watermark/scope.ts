/**
 * 明水印的范围收口(纯函数,服务端也可 import):设置里的 `visibleScope` 与当前网络区域合起来,决定明水印是否显示。
 * 内容行(账号 / 工号 / 日期时间 / 自定义)、样式与隐水印不受影响,始终照设置。
 */
import type { WatermarkSettings } from "./types";

/**
 * 明水印是否显示 = `visibleEnabled && (visibleScope === "all" || publicZone)`。
 * 结果与设置一致时原样返回同一对象(便于 `useMemo` / 依赖比较)。
 */
export function scopedWatermarkSettings(settings: WatermarkSettings, publicZone: boolean): WatermarkSettings {
  const visibleEnabled = settings.visibleEnabled && (settings.visibleScope === "all" || publicZone);
  return visibleEnabled === settings.visibleEnabled ? settings : { ...settings, visibleEnabled };
}
