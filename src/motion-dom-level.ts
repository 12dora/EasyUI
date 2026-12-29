/** 动效档位在 DOM 上的标记(库内部模块，不进公开入口;motion-policy 再导出其中的公开符号)。 */

/** 档位名的唯一属主;预设保留名、<html> 镜像读取与浮层动效都读这张表。 */
export const MOTION_DOM_LEVELS = ["default", "subtle", "none"] as const;
export type MotionDomLevel = (typeof MOTION_DOM_LEVELS)[number];

export const MOTION_DOM_ATTRIBUTE = "data-easy-motion";

/** `<html>` 上的档位镜像(最外层 MotionPolicy 写入);服务端 / 未写时为 null。 */
export function readDocumentLevel(): MotionDomLevel | null {
  if (typeof document === "undefined") return null;
  const value = document.documentElement.getAttribute(MOTION_DOM_ATTRIBUTE);
  return MOTION_DOM_LEVELS.find((level) => level === value) ?? null;
}
