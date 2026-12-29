import type { ReactNode } from "react";

/**
 * `EnterpriseSettingsPageFrame width="readable"`(0.70 前的缺省)的整页宽:64rem(`max-w-5xl`),与 `SETTINGS_WIDTH_REM.lg` 同一个数。
 * 正文栏(`EnterpriseSettingsBody`)不再用它。
 * 完整字面量(Tailwind 才扫得到);`settings-body.behavior.test.tsx` 核对它 = `SETTINGS_WIDTH_REM.lg`。
 */
export const ENTERPRISE_SETTINGS_MEASURE_CLASS = "max-w-5xl";

/** 正文栏的类(0.70):与页头同宽,不限宽。 */
export const ENTERPRISE_SETTINGS_BODY_CLASS = "w-full min-w-0";

/** 卡片里成行内容的可读宽(rem):字段、开关 / 方法行(左说明右操作)不随卡片拉到一千多像素。 */
export const ENTERPRISE_SETTINGS_MEASURE_REM = 48;
/** 完整字面量(Tailwind 才扫得到);`settings-body.behavior.test.tsx` 核对数值 = `ENTERPRISE_SETTINGS_MEASURE_REM`。 */
export const ENTERPRISE_SETTINGS_ROW_CLASS = "w-full min-w-0 max-w-[48rem]";

/**
 * 卡片里的可读内容栏(0.70):卡片 / 分区盒铺满页宽,卡片里成行的内容(字段栈、开关行、方法行「验证器 … 启用」)收在 48rem 靠左,
 * 行尾操作贴着自己的说明,不跑到一千多像素外。表格、多列栅格不必包它(列本来就分得开)。
 */
export function EnterpriseSettingsMeasure({ children }: { children: ReactNode }) {
  return (
    <div className={ENTERPRISE_SETTINGS_ROW_CLASS} data-part="enterprise-settings-measure">
      {children}
    </div>
  );
}

/**
 * 设置面的正文栏:页头(`PageHeader`)留在它外面。0.70 起正文栏与页头同宽(`w-full`),卡片 / 分区盒铺满模板宽 ——
 * 0.70 前收在 64rem 靠左,宽工作区上卡片右侧留一大块空白,读起来像被截断。
 * 卡片里成行的内容(字段栈、开关 / 方法行)收进 `EnterpriseSettingsMeasure`(48rem 靠左),不被拉成一千多像素;卡片 / 分区盒不限。
 * `EnterpriseSettingsPageFrame width="readable"`(64rem 居中)时这一层与框同宽。
 * 库内每个设置面(通用 / 登录与权限 / 通知 / 账号安全 / 外观 / 上游状态 / 无权限提示)的正文都走这一层,
 * 不要在字段或卡片上另加 `max-w-*`。
 */
export function EnterpriseSettingsBody({ children }: { children: ReactNode }) {
  return (
    <div className={ENTERPRISE_SETTINGS_BODY_CLASS} data-part="enterprise-settings-body">
      {children}
    </div>
  );
}
