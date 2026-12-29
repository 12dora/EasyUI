"use client";

import {
  EnterpriseGeneralLogoControl,
  EnterpriseGeneralSettingsSurface,
  EnterpriseSettingsFormSkeleton,
  EnterpriseSettingsPageFrame,
  type EnterpriseGeneralSettingsDefaults,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { AppearanceSettingsDemo } from "./enterprise-appearance-demo";
import { createGeneralSettingsAdapter } from "./enterprise-adapters";
import { CATALOG, DEMO_LOGO } from "./enterprise-fixtures";

/*
 * 设置页:页框、「通用」(名称 / 副标题 / Logo / 页脚)、「外观」(个人外观 / 表格密度 / 行距 / 全站外观)与表单骨架。
 * 「通用」保存后会写进库的全局设置缓存(与宿主行为一致),品牌位会随之变化。
 */

const DEFAULTS: EnterpriseGeneralSettingsDefaults = {
  "zh-CN": { title: "企业管理平台", subtitle: null, footerHtml: "© {year} 企业管理平台" },
  en: { title: "Enterprise Console", subtitle: null, footerHtml: "© {year} Enterprise Console" },
};

function GeneralSettingsDemo() {
  const [inline] = useState(() => createGeneralSettingsAdapter());
  const [toastMode] = useState(() => createGeneralSettingsAdapter());
  const [failing] = useState(() => createGeneralSettingsAdapter({ failLoad: true }));
  return (
    <Demo title="通用设置" description="中英文分别配置;传入宿主默认值后,与默认相同的字段继续跟随默认,并提供「恢复默认」。">
      <div className="flex flex-col gap-8">
        <Variant label="内联反馈 · 带宿主默认值">
          <EnterpriseSettingsPageFrame>
            <EnterpriseGeneralSettingsSurface adapter={inline} labels={CATALOG.generalSettings} defaults={DEFAULTS} defaultLogoSrc={DEMO_LOGO} />
          </EnterpriseSettingsPageFrame>
        </Variant>
        <StateGrid columns={2}>
          <Variant label="toast 反馈">
            <EnterpriseGeneralSettingsSurface adapter={toastMode} labels={CATALOG.generalSettings} feedbackMode="toast" />
          </Variant>
          <Variant label="加载失败">
            <EnterpriseGeneralSettingsSurface adapter={failing} labels={CATALOG.generalSettings} />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

function LogoControlDemo() {
  const [logo, setLogo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <Demo title="Logo 控件" description="点击、回车或拖放图片到预览块即上传;自定义后出现「恢复默认」。">
      <StateGrid columns={3}>
        <Variant label={pending ? "读取中" : logo ? "自定义" : "宿主默认"}>
          <EnterpriseGeneralLogoControl
            labels={CATALOG.generalSettings}
            logoDataUrl={logo}
            defaultLogoSrc={DEMO_LOGO}
            disabled={false}
            onChange={setLogo}
            onReadPendingChange={setPending}
          />
        </Variant>
        <Variant label="无默认 Logo">
          <EnterpriseGeneralLogoControl labels={CATALOG.generalSettings} logoDataUrl={null} defaultLogoSrc={null} disabled={false} onChange={() => undefined} onReadPendingChange={() => undefined} />
        </Variant>
        <Variant label="禁用">
          <EnterpriseGeneralLogoControl labels={CATALOG.generalSettings} logoDataUrl={DEMO_LOGO} defaultLogoSrc={null} disabled onChange={() => undefined} onReadPendingChange={() => undefined} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function EnterpriseSettingsPage() {
  return (
    <div data-gallery-page="enterprise-settings" className="flex flex-col gap-8">
      <GeneralSettingsDemo />
      <LogoControlDemo />
      <AppearanceSettingsDemo />
      <Demo title="表单骨架" description="设置表单首帧占位,两列字段。">
        <StateGrid columns={2}>
          <Variant label="默认 4 行">
            <EnterpriseSettingsFormSkeleton />
          </Variant>
          <Variant label="2 行">
            <EnterpriseSettingsFormSkeleton rows={2} testId="settings-form-skeleton-short" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
