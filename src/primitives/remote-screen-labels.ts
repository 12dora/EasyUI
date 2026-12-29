// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface RemoteScreenLabels {
  /** 画面(`role="application"`)的缺省读屏名;宿主一般用 `label` 写明是谁的画面。 */
  label: string;
  /** 还没收到第一帧且没有状态浮层时,画面中间的提示。 */
  noFrame: string;
}

/** `RemoteScreen` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const REMOTE_SCREEN_LABEL_CATALOG: BilingualLabels<RemoteScreenLabels> = {
  name: "remoteScreen",
  "zh-CN": { label: "远程画面", noFrame: "等待画面…" },
  en: { label: "Remote screen", noFrame: "Waiting for the screen…" },
};
