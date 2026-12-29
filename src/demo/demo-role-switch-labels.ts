// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface DemoRoleSwitchLabels {
  /** 控件前的说明;紧凑模式下只留给读屏。 */
  label: string;
}

/** `DemoRoleSwitch` 默认文案(zh-CN / en)。 */
export const DEMO_ROLE_SWITCH_LABEL_CATALOG: BilingualLabels<DemoRoleSwitchLabels> = {
  name: "DemoRoleSwitch",
  "zh-CN": { label: "演示身份" },
  en: { label: "Demo role" },
};
