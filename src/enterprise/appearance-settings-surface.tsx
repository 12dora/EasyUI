"use client";

/**
 * 「外观」设置页(共享面)。
 *
 * 四张卡片:
 *
 * 1. 个人外观(每个用户都有):主题卡片 / 主色 / 模式 +「跟随全站」,读写 `useAppearance()`
 *    (外壳的 `AccountPreferenceProvider` 挂着个人偏好与写回口),见 `appearance/personal-appearance-section.tsx`。
 * 2. 视觉效果(每个用户都有)。会话带了 `amountScale` / `weightScale` 偏好时再各多一行「万/亿换算显示」「重量换算显示」开关(`../amount-scale.tsx` / `../weight-scale.tsx`,各存各的)。两行,两份**互相独立**的账号偏好:**表格** 管列表行高
 * (`table/table-density.tsx`),**行距** 管全站表单里 input 之间的纵向节奏
 * (`../row-spacing.tsx`)。档位与文案一样,但各存各的、各自写回。宿主把当前值与
 * 写回口挂在 `TableDensityProvider` / `RowSpacingProvider` 上,这张页面只读写那两份
 * 上下文,自己既不取数也不落盘。于是「设置页改一下」与「所有页面的松紧」天然是同一个
 * 事实源,不会出现设置页显示宽松、列表仍然紧凑的两张皮。
 * 3. 全站外观(只有管理员,即宿主判定持有 `settings.app_setting.update` 时才画):主题 / 主色 / 模式 /
 *    锁定 / 显示页脚,存在通用设置(`/api/v1/app-settings/general` 的 `appearance*` 与 `showFooter`)里:
 *    每改一项都**紧接着 PUT 之前**再 `load()` 一份最新的通用设置,合并改动整份 PUT 回去(页面开着期间
 *    别人改的品牌字段不会被旧值盖掉),成功后 `primeEnterpriseGeneralSettings` 让外壳立刻生效。
 *    见 `appearance/site-appearance-section.tsx`。
 * 4. 水印(同样只有管理员):宿主经 `watermark` 插槽放 `WatermarkSettingsCard`(入口 `./watermark/settings`,依赖 antd,
 *    所以本页不直接引用它)。
 *
 * 文案按本包一贯的做法从 props 注入(`EnterpriseAppearanceSettingsLabels`,
 * `createEnterpriseLabelCatalog` 里有 zh / en 两份),宿主也可以自带。
 */

import type { ReactNode } from "react";
import { useAmountScale } from "../amount-scale";
import { AMOUNT_SCALE_LABEL_CATALOG } from "../amount-scale-labels";
import { useWeightScale } from "../weight-scale";
import { WEIGHT_SCALE_LABEL_CATALOG } from "../weight-scale-labels";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { PageHeader } from "../primitives/page-header";
import { Switch } from "../primitives/switch";
import { SegmentedToggle, type SegmentedToggleOption } from "../primitives/segmented-toggle";
import { useRowSpacing, type RowSpacing } from "../row-spacing";
import { useTableDensity, type TableDensity } from "../table/table-density";
import { useDefaultLabels } from "../use-default-labels";
import { APPEARANCE_THEME_LABEL_CATALOG, type EnterpriseAppearanceThemeLabels } from "./appearance/appearance-theme-labels";
import { PersonalAppearanceSection } from "./appearance/personal-appearance-section";
import { SiteAppearanceSection } from "./appearance/site-appearance-section";
import type { EnterpriseGeneralSettingsAdapter } from "./general-settings-surface";
import { ENTERPRISE_SETTINGS_ROW_CLASS, EnterpriseSettingsBody } from "./settings-body";

export interface EnterpriseAppearanceSettingsLabels {
  title: string;
  description: string;
  /** 卡片标题,例如「视觉效果」。 */
  visualTitle: string;
  /** 表格行高那一行的标签,例如「表格」。 */
  tableDensity: string;
  /** 表单行距那一行的标签,例如「行距」。 */
  rowSpacing: string;
  /** 「万/亿换算显示」开关的标签;缺省取 `AMOUNT_SCALE_LABEL_CATALOG`。 */
  amountScale?: string;
  /** 「万/亿换算显示」开关下的说明;缺省取 `AMOUNT_SCALE_LABEL_CATALOG`。 */
  amountScaleHint?: string;
  /** 「重量换算显示」开关的标签;缺省取 `WEIGHT_SCALE_LABEL_CATALOG`。 */
  weightScale?: string;
  /** 「重量换算显示」开关下的说明;缺省取 `WEIGHT_SCALE_LABEL_CATALOG`。 */
  weightScaleHint?: string;
  /** 行距「紧凑」/ 表格「紧凑」。 */
  densityCompact: string;
  /** 行距「适中」(`cozy`);表格行高只有两档,不用这一项。 */
  densityCozy: string;
  densityComfortable: string;
  /** 写回账号偏好时的状态字。 */
  saving: string;
  /** 写回失败的提示语;由宿主在自己的提示通道里用(它才知道用 toast 还是别的)。 */
  saveFailed: string;
  /** 开关文案,例如「显示页脚」。 */
  showFooter: string;
  /** 开关下方一句说明:这是影响所有用户的全局设置。 */
  showFooterHint?: string;
  /** 读取全局设置失败的提示语。 */
  globalLoadFailed: string;
  /** 重试按钮。 */
  retry: string;
  /** 全局设置保存成功的 toast。 */
  globalSaved: string;
  /** 全局设置保存失败的 toast。 */
  globalSaveFailed: string;
  /**
   * 主题部分(个人外观 / 全站外观)的文案;可只给部分键,缺的按界面语言取
   * `APPEARANCE_THEME_LABEL_CATALOG`。`createEnterpriseLabelCatalog` 给的是完整一份。
   */
  theme?: Partial<EnterpriseAppearanceThemeLabels>;
}

export interface EnterpriseAppearanceSettingsSurfaceProps {
  labels: EnterpriseAppearanceSettingsLabels;
  /**
   * 当前用户能否改全局设置 —— 宿主按 `settings.app_setting.update` 判定。为 `false`
   * (默认)时全局卡片整块不渲染。
   */
  canManageGlobal?: boolean;
  /**
   * 通用设置的传输口,与「通用」页用的是同一个 adapter。全局卡片只在它与
   * `canManageGlobal` 同时给出时渲染。
   */
  generalSettingsAdapter?: EnterpriseGeneralSettingsAdapter;
  /**
   * 水印卡片插槽:放 `<WatermarkSettingsCard …/>`(`@easy-enterprise/ui/watermark/settings`)。
   * 只在 `canManageGlobal` 时渲染,位于全站外观之后。
   */
  watermark?: ReactNode;
  /** 界面语言,决定 `labels.theme` 缺省键取哪份 `APPEARANCE_THEME_LABEL_CATALOG`;缺省跟随 `UiLocaleProvider`。 */
  locale?: UiLocale;
  /** 整页测试标识;子部件为 `${testId}-density-section` / `${testId}-personal-section` / `${testId}-global-section` 等。缺省 `appearance-settings-page`。 */
  testId?: string;
}

/**
 * 两行共用的档位类型。表格密度(紧凑 / 宽松两档)与行距(紧凑 / 适中 / 宽松三档)是两份独立偏好,
 * 这一行的控件只写一次(`DensityRow`),各自传自己的值、选项与写回口。
 */
type DensityChoice = RowSpacing | TableDensity;

function tableDensityOptions(labels: EnterpriseAppearanceSettingsLabels): readonly SegmentedToggleOption<TableDensity>[] {
  return [
    { value: "compact", label: labels.densityCompact },
    { value: "comfortable", label: labels.densityComfortable },
  ];
}

function rowSpacingOptions(labels: EnterpriseAppearanceSettingsLabels): readonly SegmentedToggleOption<RowSpacing>[] {
  return [
    { value: "compact", label: labels.densityCompact },
    { value: "cozy", label: labels.densityCozy },
    { value: "comfortable", label: labels.densityComfortable },
  ];
}

/**
 * 完整的「外观」设置页:自带 `PageHeader`,所以它是本页唯一的 H1 —— 宿主把它放进
 * 设置页框架里就行,不要在外面再画一个标题。
 */
export function EnterpriseAppearanceSettingsSurface({
  labels,
  canManageGlobal = false,
  generalSettingsAdapter,
  watermark,
  locale,
  testId = "appearance-settings-page",
}: EnterpriseAppearanceSettingsSurfaceProps) {
  const themeLabels = useDefaultLabels(APPEARANCE_THEME_LABEL_CATALOG, labels.theme, locale);
  return (
    <div data-test-id={testId}>
      <PageHeader spaced title={labels.title} subtitle={labels.description} />
      {/* 兜底 16px = 改造前的 space-y-4,与 theme.css 缺省档(紧凑,0.50 起为 4px)无关,仅在没引 theme.css 的宿主里生效。 */}
      <EnterpriseSettingsBody>
        <div className="space-y-[var(--ui-gap-md,16px)]">
          <PersonalAppearanceSection labels={themeLabels} testId={testId} />
          <DensitySection labels={labels} testId={testId} locale={locale} />
          {canManageGlobal && generalSettingsAdapter ? (
            <SiteAppearanceSection labels={labels} themeLabels={themeLabels} adapter={generalSettingsAdapter} testId={testId} />
          ) : null}
          {canManageGlobal ? watermark : null}
        </div>
      </EnterpriseSettingsBody>
    </div>
  );
}

/**
 * 卡片里的一行设置:左边一句标签,右边控件,同一条基线上。
 *
 * 刻意不用 `Field` —— `Field` 是"标签在上、控件在下"的录入布局,而设置页要的是
 * 一行一个开关的清单式排布,以后再加一行(比如字号、主题)直接多写一个
 * `<SettingRow>` 就行。窄屏时 `flex-wrap` 让控件掉到下一行,不会把标签挤没。
 */
function SettingRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <span className="text-body text-ink">{label}</span>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

/**
 * 「视觉效果」里的一行档位设置:左标签、右分段控件,写回在途时控件旁边挂一句状态。
 *
 * 表格与行距共用这一段标记 —— 它们的差别只有"读哪份上下文、写哪个 test id",
 * 所以差别全部从 props 进来,markup 只此一份。
 */
function DensityRow<T extends DensityChoice>({
  label,
  labels,
  options,
  value,
  saving,
  testIdPrefix,
  onChange,
}: {
  label: string;
  labels: EnterpriseAppearanceSettingsLabels;
  options: readonly SegmentedToggleOption<T>[];
  value: T;
  saving: boolean;
  testIdPrefix: string;
  onChange: (next: T) => void | Promise<void>;
}) {
  return (
    <SettingRow label={label}>
      <SegmentedToggle<T>
        value={value}
        options={options.map((option) => ({ ...option, disabled: saving }))}
        aria-label={label}
        testId={`${testIdPrefix}-toggle`}
        dataOptionAttribute="data-density"
        onChange={(next) => {
          if (next === value) return;
          // 写回失败的回滚与提示是宿主的事(它才知道用什么提示通道);
          // 这里只保证一次未捕获的 rejection 不会冒到控制台。
          void Promise.resolve(onChange(next)).catch(() => undefined);
        }}
      />
      {saving ? (
        <span className="text-caption text-ink-faint" data-test-id={`${testIdPrefix}-saving`}>
          {labels.saving}
        </span>
      ) : null}
    </SettingRow>
  );
}

interface ScaleRowProps {
  /** 这一项的名称与说明(宿主覆盖 > 双语默认)。 */
  label: string;
  hint: string;
  checked: boolean;
  saving: boolean;
  /** 会话带了这项偏好;老后端没有这个键 → 不画,功能保持开。 */
  available: boolean;
  onChange: (next: boolean) => void | Promise<void>;
  labels: EnterpriseAppearanceSettingsLabels;
  /** test id 前缀,如 `<testId>-amount-scale`。 */
  prefix: string;
  locale?: UiLocale;
}

/** 「换算显示」开关一行(万/亿、吨/万吨共用):会话带了这项偏好且界面是中文才画(提示只在中文环境出现)。 */
function ScaleRow({ label, hint, checked, saving, available, onChange, labels, prefix, locale }: ScaleRowProps) {
  const uiLocale = resolveUiLocale(locale, useUiLocale());
  if (!available || uiLocale !== "zh-CN") return null;
  return (
    <SettingRow
      label={
        <span className="flex flex-col">
          <span>{label}</span>
          <span className="text-caption text-ink-soft" data-test-id={`${prefix}-hint`}>
            {hint}
          </span>
        </span>
      }
    >
      {saving ? (
        <span className="text-caption text-ink-faint" data-test-id={`${prefix}-saving`}>
          {labels.saving}
        </span>
      ) : null}
      <Switch
        checked={checked}
        disabled={saving}
        aria-label={label}
        testId={`${prefix}-switch`}
        onChange={(next) => {
          void Promise.resolve(onChange(next)).catch(() => undefined);
        }}
      />
    </SettingRow>
  );
}

/** 「万/亿换算显示」一行。 */
function AmountScaleRow({ labels, testId, locale }: { labels: EnterpriseAppearanceSettingsLabels; testId: string; locale?: UiLocale }) {
  const { amountScale, setAmountScale, saving, available } = useAmountScale();
  const fallback = useDefaultLabels(AMOUNT_SCALE_LABEL_CATALOG, undefined, locale);
  return (
    <ScaleRow
      label={labels.amountScale ?? fallback.label}
      hint={labels.amountScaleHint ?? fallback.hint}
      checked={amountScale}
      saving={saving}
      available={available}
      onChange={setAmountScale}
      labels={labels}
      prefix={`${testId}-amount-scale`}
      locale={locale}
    />
  );
}

/** 「重量换算显示」一行,紧跟万/亿换算,各存各的偏好。 */
function WeightScaleRow({ labels, testId, locale }: { labels: EnterpriseAppearanceSettingsLabels; testId: string; locale?: UiLocale }) {
  const { weightScale, setWeightScale, saving, available } = useWeightScale();
  const fallback = useDefaultLabels(WEIGHT_SCALE_LABEL_CATALOG, undefined, locale);
  return (
    <ScaleRow
      label={labels.weightScale ?? fallback.label}
      hint={labels.weightScaleHint ?? fallback.hint}
      checked={weightScale}
      saving={saving}
      available={available}
      onChange={setWeightScale}
      labels={labels}
      prefix={`${testId}-weight-scale`}
      locale={locale}
    />
  );
}

/** 两行档位,各读各的上下文:表格行高一行、表单行距一行,保存状态也各算各的。 */
function DensitySection({ labels, testId, locale }: { labels: EnterpriseAppearanceSettingsLabels; testId: string; locale?: UiLocale }) {
  const { density, setDensity, saving } = useTableDensity();
  const { rowSpacing, setRowSpacing, saving: rowSpacingSaving } = useRowSpacing();
  return (
    <div className="rounded-[var(--radius-surface)] border border-hairline bg-paper p-4" data-test-id={`${testId}-density-section`}>
      <p className="text-card-title font-semibold text-ink" data-test-id={`${testId}-visual-title`}>{labels.visualTitle}</p>
      <div className={`mt-4 space-y-[var(--ui-gap-md,16px)] ${ENTERPRISE_SETTINGS_ROW_CLASS}`}>
        <DensityRow
          label={labels.tableDensity}
          labels={labels}
          options={tableDensityOptions(labels)}
          value={density}
          saving={saving}
          testIdPrefix={`${testId}-density`}
          onChange={setDensity}
        />
        <DensityRow
          label={labels.rowSpacing}
          labels={labels}
          options={rowSpacingOptions(labels)}
          value={rowSpacing}
          saving={rowSpacingSaving}
          testIdPrefix={`${testId}-row-spacing`}
          onChange={setRowSpacing}
        />
        <AmountScaleRow labels={labels} testId={testId} locale={locale} />
        <WeightScaleRow labels={labels} testId={testId} locale={locale} />
      </div>
    </div>
  );
}
