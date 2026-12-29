"use client";

import {
  EasyUIProvider,
  RowSpacingProvider,
  DEFAULT_SITE_APPEARANCE,
  type RowSpacing,
  type SiteAppearanceSettings,
  type UserAppearancePreference,
} from "@easy-enterprise/ui";
import { TableDensityProvider, type TableDensity } from "@easy-enterprise/ui/table";
import { EnterpriseAppearanceSettingsSurface, type EnterpriseGeneralSettingsAdapter, type EnterpriseGeneralSettingsValue } from "@easy-enterprise/ui/enterprise";
import { WatermarkSettingsCard } from "@easy-enterprise/ui/watermark/settings";
import { useState, type ReactNode } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { GENERAL_VALUE } from "./enterprise-adapters";
import { CATALOG, delay } from "./enterprise-fixtures";
import { WATERMARK_DEMO_IDENTITY, createMemoryWatermarkAdapter } from "./watermark-fixtures";

/*
 * 「外观」设置页:个人外观(主题卡片 / 主色 / 模式 + 跟随全站)、视觉效果(表格 / 行距)、全站外观与水印(管理员)。
 * 个人偏好与全站设置都用本地 state 模拟写回(约 300ms)。外观是全页的:最近一次改动的那个示例决定陈列站当前配色。
 */

/** 通用设置里的四个外观字段 → 全站外观(缺的用缺省)。 */
function siteOf(value: EnterpriseGeneralSettingsValue): SiteAppearanceSettings {
  return {
    theme: value.appearanceTheme ?? DEFAULT_SITE_APPEARANCE.theme,
    accent: value.appearanceAccent ?? null,
    colorScheme: value.appearanceColorScheme ?? DEFAULT_SITE_APPEARANCE.colorScheme,
    locked: value.appearanceLocked === true,
  };
}

/** 模拟通用设置后端:保存后把全站外观回灌给示例的 Provider(宿主由外壳的通用设置缓存完成这一步)。 */
function createAppearanceAdapter(initial: EnterpriseGeneralSettingsValue, onSite: (site: SiteAppearanceSettings) => void): EnterpriseGeneralSettingsAdapter {
  let value = initial;
  return {
    load: () => delay(value),
    save: (next) => {
      value = next;
      return delay(value);
    },
    onSaved: (saved) => onSite(siteOf(saved)),
  };
}

function DemoProviders({ site, children }: { site: SiteAppearanceSettings; children: ReactNode }) {
  const [user, setUser] = useState<Partial<UserAppearancePreference>>({});
  const [density, setDensity] = useState<TableDensity>("compact");
  const [rowSpacing, setRowSpacing] = useState<RowSpacing>("compact");
  return (
    <EasyUIProvider
      appearance={{
        site,
        user,
        onUserChange: async (patch) => {
          await delay(null);
          setUser((current) => ({ ...current, ...patch }));
        },
      }}
    >
      <TableDensityProvider value={density} onChange={async (next) => setDensity(await delay(next))}>
        <RowSpacingProvider value={rowSpacing} onChange={async (next) => setRowSpacing(await delay(next))}>
          {children}
        </RowSpacingProvider>
      </TableDensityProvider>
    </EasyUIProvider>
  );
}

function AdminVariant() {
  const [site, setSite] = useState<SiteAppearanceSettings>(DEFAULT_SITE_APPEARANCE);
  const [adapter] = useState(() => createAppearanceAdapter(GENERAL_VALUE, setSite));
  const [watermarkAdapter] = useState(() => createMemoryWatermarkAdapter({ visibleEnabled: true }));
  return (
    <DemoProviders site={site}>
      <EnterpriseAppearanceSettingsSurface
        labels={CATALOG.appearanceSettings}
        canManageGlobal
        generalSettingsAdapter={adapter}
        watermark={<WatermarkSettingsCard adapter={watermarkAdapter} previewIdentity={WATERMARK_DEMO_IDENTITY} testId="appearance-settings-page-watermark" />}
      />
    </DemoProviders>
  );
}

const LOCKED_SITE: SiteAppearanceSettings = { theme: "corporate", accent: null, colorScheme: "light", locked: true };

export function AppearanceSettingsDemo() {
  return (
    <Demo title="外观设置" description="个人外观与视觉效果每个人都有;有全局权限时多出「全站外观」(主题 / 主色 / 模式 / 锁定 / 页脚)与水印卡片(宿主经 watermark 插槽传入)。">
      <StateGrid columns={2}>
        <Variant label="普通成员">
          <DemoProviders site={DEFAULT_SITE_APPEARANCE}>
            <EnterpriseAppearanceSettingsSurface labels={CATALOG.appearanceSettings} />
          </DemoProviders>
        </Variant>
        <Variant label="管理员已锁定全站外观">
          <DemoProviders site={LOCKED_SITE}>
            <EnterpriseAppearanceSettingsSurface labels={CATALOG.appearanceSettings} />
          </DemoProviders>
        </Variant>
        <Variant label="管理员(含全站外观)">
          <AdminVariant />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
