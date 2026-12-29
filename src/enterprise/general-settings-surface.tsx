"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { AccentId, ColorScheme, ThemeId } from "../appearance/types";
import { UI_LOCALES } from "../label-locale";
import { toast } from "../toast";
import { Button } from "../primitives/button";
import { Card } from "../primitives/card-root";
import { Field, Input, Textarea } from "../primitives/field";
import { InlineNotice } from "../primitives/inline-notice";
import { AsyncStateTransition } from "../primitives/async-state-transition";
import { PageHeader } from "../primitives/page-header";
import { TabSwitch, TabSwitchPanel } from "../primitives/tab-switch";
import { TabList, type TabDefinition } from "../primitives/tabs";
import { EnterpriseSettingsBody, EnterpriseSettingsMeasure } from "./settings-body";
import { useLatestLoad } from "../primitives/use-latest-load";
import { EnterpriseSettingsFormSkeleton } from "./surface-helpers";
import { primeEnterpriseGeneralSettings, useEnterpriseDefaultBrandLogo } from "./general-settings-store";
import { EnterpriseGeneralLogoControl, joinAccessibleLabel } from "./general-logo-control";
import { ResetToDefault } from "./general-settings-reset";
import { FIELD_KEYS, defaultFor, withEffectiveValues, foldDefaults, type TextFieldKey, type LocaleFieldKind } from "./general-settings-defaults";

export { ENTERPRISE_LOGO_MAX_BYTES } from "./general-logo-control";

export interface EnterpriseGeneralSettingsValue {
  titleZh: string;
  titleEn: string;
  subtitleZh: string;
  subtitleEn: string;
  footerHtmlZh: string;
  footerHtmlEn: string;
  /** `data:image/(png|jpeg|webp);base64,…`, or null for "use the host default". */
  logoDataUrl: string | null;
  /**
   * Global switch (设置 → 外观): render the footer for every user. Missing is
   * treated as `true`, so older backends and hand-built values keep the footer;
   * read it through `resolveEnterpriseShowFooter`, never with a bare truthiness check.
   */
  showFooter?: boolean;
  /**
   * 全站外观(设置 → 外观):主题预设 / 强调色(null = 预设自带)/ 明暗模式 / 锁定成员修改。
   * 老后端不返回;读取请用 `siteAppearanceFromSettings`。「通用」页保存时不送这四项(后端缺省即保留)。
   */
  appearanceTheme?: ThemeId;
  appearanceAccent?: AccentId | null;
  appearanceColorScheme?: ColorScheme;
  appearanceLocked?: boolean;
}

export interface EnterpriseGeneralSettingsAdapter {
  load(): Promise<EnterpriseGeneralSettingsValue>;
  save(value: EnterpriseGeneralSettingsValue): Promise<EnterpriseGeneralSettingsValue>;
  onSaved?(value: EnterpriseGeneralSettingsValue): void;
}

export interface EnterpriseGeneralSettingsLabels {
  title: string;
  description: string;
  loading: string;
  loadFailed: string;
  retry: string;
  localeTabs: { "zh-CN": string; en: string };
  appTitle: string;
  subtitle: string;
  footerHtml: string;
  footerHtmlHint: string;
  logo: string;
  /** Format rule, shown in the Logo label's info tooltip. */
  logoHint: string;
  /** Accessible name of the hidden file input; also the upload button text when `logoUploadAction` is absent. */
  logoUpload: string;
  /** Upload button text while the host default logo is in use (「上传」). */
  logoUploadAction?: string;
  /** Button / tile overlay text while a custom logo is set (「更换」). */
  logoReplace?: string;
  /** Resets the custom logo back to the host default (「恢复默认」). */
  logoRemove: string;
  /** Text button that puts a field back to the host default (「恢复默认」). */
  resetToDefault?: string;
  logoInvalid: string;
  logoTooLarge: string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
}

export type EnterpriseGeneralSettingsLocale = "zh-CN" | "en";

export interface EnterpriseGeneralSettingsLocaleDefaults {
  /** 宿主在该语言下的默认应用名称(未存值时外壳显示的名称)。 */
  title: string;
  /** 宿主默认副标题;null / undefined 表示没有。 */
  subtitle?: string | null;
  /** 宿主默认页脚,可含 {year}。 */
  footerHtml?: string | null;
}

export type EnterpriseGeneralSettingsDefaults = Record<EnterpriseGeneralSettingsLocale, EnterpriseGeneralSettingsLocaleDefaults>;

const LOCALE_TABS_ID = "general-settings-locale";
const EMPTY_VALUE: EnterpriseGeneralSettingsValue = {
  titleZh: "",
  titleEn: "",
  subtitleZh: "",
  subtitleEn: "",
  footerHtmlZh: "",
  footerHtmlEn: "",
  logoDataUrl: null,
  showFooter: true,
};

function normalize(value: EnterpriseGeneralSettingsValue): EnterpriseGeneralSettingsValue {
  return {
    titleZh: value.titleZh ?? "",
    titleEn: value.titleEn ?? "",
    subtitleZh: value.subtitleZh ?? "",
    subtitleEn: value.subtitleEn ?? "",
    footerHtmlZh: value.footerHtmlZh ?? "",
    footerHtmlEn: value.footerHtmlEn ?? "",
    logoDataUrl: value.logoDataUrl ? value.logoDataUrl : null,
    showFooter: value.showFooter !== false,
    ...appearanceFieldsOf(value),
  };
}

const APPEARANCE_FIELDS = ["appearanceTheme", "appearanceAccent", "appearanceColorScheme", "appearanceLocked"] as const;
type AppearanceField = (typeof APPEARANCE_FIELDS)[number];

/** 外观四项原样带过(只带给了值的):保存后 prime 的值要保留它们,外壳的全站外观才不会掉回缺省。 */
function appearanceFieldsOf(value: EnterpriseGeneralSettingsValue): Partial<Pick<EnterpriseGeneralSettingsValue, AppearanceField>> {
  const picked: Partial<Record<AppearanceField, unknown>> = {};
  for (const key of APPEARANCE_FIELDS) if (value[key] !== undefined) picked[key] = value[key];
  return picked as Partial<Pick<EnterpriseGeneralSettingsValue, AppearanceField>>;
}

/**
 * The PUT body of this page: every field it edits, and deliberately NOT
 * `showFooter` nor the four `appearance*` fields. Those live on 外观; the backend
 * keeps the stored value when a field is omitted, so a draft loaded before another
 * administrator flipped the footer or changed the site appearance cannot revert it on Save.
 */
function toSavePayload(
  value: EnterpriseGeneralSettingsValue,
  defaults?: EnterpriseGeneralSettingsDefaults,
): EnterpriseGeneralSettingsValue {
  const {
    showFooter: _notEditedHere,
    appearanceTheme: _theme,
    appearanceAccent: _accent,
    appearanceColorScheme: _colorScheme,
    appearanceLocked: _locked,
    ...payload
  } = foldDefaults(normalize(value), defaults);
  return payload;
}

interface GeneralSettingsController {
  value: EnterpriseGeneralSettingsValue | null;
  loading: boolean;
  saving: boolean;
  loadFailed: boolean;
  update(patch: Partial<EnterpriseGeneralSettingsValue>): void;
  refresh(): Promise<void>;
  save(current: EnterpriseGeneralSettingsValue): Promise<void>;
}

function useGeneralSettingsController(
  adapter: EnterpriseGeneralSettingsAdapter,
  labels: EnterpriseGeneralSettingsLabels,
  toastMode: boolean,
  defaults?: EnterpriseGeneralSettingsDefaults,
): GeneralSettingsController {
  // 宿主常内联传 defaults;放进 ref 免得每次渲染都换掉 refresh 并触发重新加载。
  const defaultsRef = useRef(defaults);
  useEffect(() => { defaultsRef.current = defaults; });
  const [value, setValue] = useState<EnterpriseGeneralSettingsValue | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const loads = useLatestLoad();
  const refresh = useCallback(async () => {
    const round = loads.begin();
    setLoading(true);
    setLoadFailed(false);
    try {
      const loaded = normalize(await adapter.load());
      if (!round.aborted) setValue(withEffectiveValues(loaded, defaultsRef.current));
    } catch {
      if (round.aborted) return;
      setLoadFailed(true);
      if (toastMode) toast.error(labels.loadFailed);
    } finally {
      if (!round.aborted) setLoading(false);
    }
  }, [adapter, labels.loadFailed, loads, toastMode]);
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);
  const save = useCallback(async (current: EnterpriseGeneralSettingsValue) => {
    setSaving(true);
    try {
      // 返回的是落库后的整行(含 showFooter):用它写共享缓存并通知,已挂载的壳(品牌、页脚)免刷新同步。
      const next = normalize(await adapter.save(toSavePayload(current, defaultsRef.current)));
      setValue(withEffectiveValues(next, defaultsRef.current));
      primeEnterpriseGeneralSettings(next);
      adapter.onSaved?.(next);
      toast.success(labels.saved);
    } catch {
      toast.error(labels.saveFailed);
    } finally {
      setSaving(false);
    }
  }, [adapter, labels.saved, labels.saveFailed]);
  const update = useCallback((patch: Partial<EnterpriseGeneralSettingsValue>) => {
    setValue((current) => ({ ...(current ?? EMPTY_VALUE), ...patch }));
  }, []);
  return { value, loading, saving, loadFailed, update, refresh, save };
}

function GeneralLocaleFields({
  labels,
  locale,
  value,
  defaults,
  disabled,
  onChange,
  testId,
}: {
  labels: EnterpriseGeneralSettingsLabels;
  locale: EnterpriseGeneralSettingsLocale;
  value: EnterpriseGeneralSettingsValue;
  defaults?: EnterpriseGeneralSettingsDefaults;
  disabled: boolean;
  onChange: (patch: Partial<EnterpriseGeneralSettingsValue>) => void;
  testId: string;
}) {
  const suffix = locale === "en" ? "en" : "zh";
  const keys = FIELD_KEYS[locale];
  const resetLabel = labels.resetToDefault ?? "";
  const patch = (key: TextFieldKey, next: string) => ({ [key]: next }) as Partial<EnterpriseGeneralSettingsValue>;
  // 恢复默认后按钮随即消失,焦点改落到对应输入框,不掉回 <body>。
  const titleRef = useRef<HTMLInputElement | null>(null);
  const subtitleRef = useRef<HTMLInputElement | null>(null);
  const footerRef = useRef<HTMLTextAreaElement | null>(null);
  const controls = { title: titleRef, subtitle: subtitleRef, footerHtml: footerRef };
  const fieldLabels = { title: labels.appTitle, subtitle: labels.subtitle, footerHtml: labels.footerHtml };
  const reset = (kind: LocaleFieldKind) => {
    const fallback = defaultFor(defaults, locale, kind);
    const restore = () => {
      onChange(patch(keys[kind], fallback));
      requestAnimationFrame(() => controls[kind].current?.focus());
    };
    return (
      <ResetToDefault
        label={resetLabel}
        aria-label={joinAccessibleLabel(resetLabel, fieldLabels[kind])}
        visible={Boolean(defaults && resetLabel) && value[keys[kind]].trim() !== fallback.trim()}
        disabled={disabled}
        onReset={restore}
        testId={`${testId}-reset-${kind === "footerHtml" ? "footer" : kind}-${suffix}`}
      />
    );
  };
  return (
    <div className="ui-stack">
      <Field label={labels.appTitle} info={reset("title")}>
        <Input
          ref={titleRef}
          value={value[keys.title]}
          disabled={disabled}
          maxLength={80}
          onChange={(event) => onChange(patch(keys.title, event.target.value))}
          data-test-id={`${testId}-title-${suffix}`}
        />
      </Field>
      <Field label={labels.subtitle} info={reset("subtitle")}>
        <Input
          ref={subtitleRef}
          value={value[keys.subtitle]}
          disabled={disabled}
          maxLength={200}
          onChange={(event) => onChange(patch(keys.subtitle, event.target.value))}
          data-test-id={`${testId}-subtitle-${suffix}`}
        />
      </Field>
      <Field label={labels.footerHtml} info={reset("footerHtml")} hint={labels.footerHtmlHint}>
        <Textarea
          ref={footerRef}
          rows={4}
          value={value[keys.footerHtml]}
          disabled={disabled}
          onChange={(event) => onChange(patch(keys.footerHtml, event.target.value))}
          className="font-mono text-caption"
          data-test-id={`${testId}-footer-html-${suffix}`}
        />
      </Field>
    </div>
  );
}

const LOCALES: readonly EnterpriseGeneralSettingsLocale[] = UI_LOCALES;

function localeTabs(labels: EnterpriseGeneralSettingsLabels, testId: string): TabDefinition[] {
  return LOCALES.map((locale) => ({
    key: locale,
    label: labels.localeTabs[locale],
    testId: `${testId}-locale-tab-${locale}`,
  }));
}

function GeneralSettingsForm({
  labels,
  controller,
  locale,
  defaultLogoSrc,
  defaults,
  onLocaleChange,
  testId,
}: {
  labels: EnterpriseGeneralSettingsLabels;
  controller: GeneralSettingsController;
  locale: EnterpriseGeneralSettingsLocale;
  defaultLogoSrc: string | null;
  defaults?: EnterpriseGeneralSettingsDefaults;
  onLocaleChange: (locale: EnterpriseGeneralSettingsLocale) => void;
  testId: string;
}) {
  const value = controller.value ?? EMPTY_VALUE;
  // A picked file is not part of the draft until the browser has finished
  // reading it. Saving in that window would send the previous logo and then look
  // like the upload was lost, so Save waits for the read; the fields stay
  // editable because they are unaffected by it.
  const [logoReadPending, setLogoReadPending] = useState(false);
  // Saving disables every control, logo included: the response replaces the
  // draft, so an edit typed while the PUT is in flight would be silently
  // discarded. No editable control during a save means no edit to lose.
  const disabled = !controller.value || controller.loading || controller.saving;
  return (
    <div className="ui-stack-lg" data-test-id={`${testId}-section`}>
      <Card testId={`${testId}-logo-card`}>
        <EnterpriseGeneralLogoControl
          labels={labels}
          logoDataUrl={value.logoDataUrl}
          defaultLogoSrc={defaultLogoSrc}
          disabled={disabled}
          onChange={(next) => controller.update({ logoDataUrl: next })}
          onReadPendingChange={setLogoReadPending}
          testId={`${testId}-logo`}
        />
      </Card>
      {/* 语言切换在卡片顶部(TabList inset),每种语言一个常驻面板(TabSwitch:不重挂、切换只淡入,跟随 MotionPolicy);
          字段值全在 controller 草稿里,隐藏面板不持有额外状态。 */}
      <Card flush testId={`${testId}-locale-card`}>
        <TabList
          idBase={LOCALE_TABS_ID}
          aria-label={labels.title}
          tabs={localeTabs(labels, testId)}
          activeKey={locale}
          onSelect={(key) => onLocaleChange(key as EnterpriseGeneralSettingsLocale)}
          inset
        />
        <TabSwitch idBase={LOCALE_TABS_ID} activeKey={locale} order={LOCALES}>
          {LOCALES.map((tab) => (
            <TabSwitchPanel key={tab} tab={tab} inset="x">
              <EnterpriseSettingsMeasure>
              <GeneralLocaleFields
                labels={labels}
                locale={tab}
                value={value}
                defaults={defaults}
                disabled={disabled}
                onChange={(patch) => controller.update(patch)}
                testId={testId}
              />
              </EnterpriseSettingsMeasure>
            </TabSwitchPanel>
          ))}
        </TabSwitch>
      </Card>
      <div className="flex justify-end">
        <Button
          variant="primary"
          busy={controller.saving}
          disabled={disabled || logoReadPending}
          onClick={() => void controller.save(value)}
          testId={`${testId}-save`}
        >
          {controller.saving ? labels.saving : labels.save}
        </Button>
      </div>
    </div>
  );
}

/**
 * Complete "general" application settings page: brand logo, per-language app
 * title / subtitle / footer HTML, one Save.
 *
 * The Logo control always previews the logo in use: the uploaded one, or the
 * host default otherwise. That default comes from `defaultLogoSrc`, and failing
 * that from the brand fallback the host's shell already resolves.
 *
 * The surface owns its own `PageHeader` and is therefore the page's only H1 —
 * hosts wrap it in `EnterpriseSettingsPageFrame`, which no longer paints a
 * parent "Settings" heading of its own.
 *
 * `inline` (default) uses the inline load path: loading text, then an
 * `InlineNotice` + retry on failure. `toast` uses toast feedback:
 * a skeleton while loading, a permanent Refresh action in the header, and a
 * rejected refresh that leaves the last successful form untouched.
 */
export function EnterpriseGeneralSettingsSurface({
  adapter,
  labels,
  feedbackMode = "inline",
  defaultLogoSrc,
  defaults,
  testId = "general-settings-page",
}: {
  adapter: EnterpriseGeneralSettingsAdapter;
  labels: EnterpriseGeneralSettingsLabels;
  feedbackMode?: "inline" | "toast";
  /**
   * The host's bundled default logo, previewed while no custom logo is stored.
   * Optional: a host whose shell brands itself through `resolveEnterpriseBrand`
   * is already known to the package and needs no wiring here.
   */
  defaultLogoSrc?: string | null;
  /**
   * 宿主各语言的默认名称 / 副标题 / 页脚。传了之后文本框显示生效值(存值或默认值),
   * 保存时与默认值相同的字段发 "",继续跟随默认值;并提供「恢复默认」。
   */
  defaults?: EnterpriseGeneralSettingsDefaults;
  /**
   * 整页测试标识;子部件为 `${testId}-section` / `-save` / `-refresh` / `-logo-*` / `-title-zh` /
   * `-locale-tab-en` 等。缺省 `general-settings-page`。
   */
  testId?: string;
}) {
  const toastMode = feedbackMode === "toast";
  const controller = useGeneralSettingsController(adapter, labels, toastMode, defaults);
  const [locale, setLocale] = useState<EnterpriseGeneralSettingsLocale>("zh-CN");
  const registeredLogo = useEnterpriseDefaultBrandLogo();
  const hostLogo = defaultLogoSrc ?? registeredLogo;
  const form = (
    <GeneralSettingsForm
      labels={labels}
      controller={controller}
      locale={locale}
      defaultLogoSrc={hostLogo}
      defaults={defaults}
      onLocaleChange={setLocale}
      testId={testId}
    />
  );
  const header = (
    <PageHeader spaced
      title={labels.title}
      subtitle={labels.description}
      actions={
        toastMode ? (
          <Button
            variant="outline"
            size="sm"
            busy={controller.loading}
            disabled={controller.saving}
            onClick={() => void controller.refresh()}
            testId={`${testId}-refresh`}
          >
            {labels.retry}
          </Button>
        ) : null
      }
    />
  );
  return (
    <section data-test-id={testId} data-enterprise-surface="general-settings">
      {header}
      <EnterpriseSettingsBody>
        {toastMode ? (
          <AsyncStateTransition
            state={controller.loading && !controller.value ? "loading" : controller.value ? "ready" : "empty"}
            minHeight={360}
            testId={`${testId}-async`}
            loading={<EnterpriseSettingsFormSkeleton testId={`${testId}-skeleton`} rows={2} />}
            empty={form}
            ready={form}
          />
        ) : (
          <InlineBody controller={controller} labels={labels} form={form} testId={testId} />
        )}
      </EnterpriseSettingsBody>
    </section>
  );
}

function InlineBody({
  controller,
  labels,
  form,
  testId,
}: {
  controller: GeneralSettingsController;
  labels: EnterpriseGeneralSettingsLabels;
  form: ReactNode;
  testId: string;
}) {
  if (controller.loading) return <p className="text-body text-ink-soft">{labels.loading}</p>;
  if (controller.loadFailed || !controller.value) {
    return (
      <InlineNotice
        tone="error"
        message={labels.loadFailed}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void controller.refresh()}
            testId={`${testId}-refresh`}
          >
            {labels.retry}
          </Button>
        }
      />
    );
  }
  return <div>{form}</div>;
}
