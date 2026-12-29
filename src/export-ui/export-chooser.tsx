"use client";

import { resolveUiLocale, type UiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { Button, type ButtonProps, type ButtonSize } from "../primitives/button";
import { MenuButton } from "../primitives/action-menu";
import { useDefaultLabels } from "../use-default-labels";
import { EXPORT_CHOOSER_LABEL_CATALOG, type ExportChooserLabels } from "./export-labels";
import { partId } from "../primitives/test-id";
import { usePublicZone } from "../public-zone/context";

/** 导出范围:`page` = 当前页(前端 CSV),`all` = 全部(服务端)。 */
export type ExportScope = "page" | "all";

/**
 * 显示哪些导出项,回调跟着范围走:缺省两项都有;
 * `scopes={["page"]}`(如服务端不支持全量导出)/ `scopes={["all"]}` 只剩一项时渲染为普通按钮,不再弹菜单。
 */
type ExportScopeProps =
  | { scopes?: readonly ["page", "all"]; onExportPage: () => void; onExportAll: () => void }
  | { scopes: readonly ["page"]; onExportPage: () => void; onExportAll?: never }
  | { scopes: readonly ["all"]; onExportAll: () => void; onExportPage?: never };

interface ExportChooserBaseProps {
  /** 当前页条数,显示在「导出当前页」右侧;不给不显示。 */
  pageCount?: number;
  /** 全部条数(服务端总数),显示在「导出全部」右侧;不给不显示。 */
  total?: number;
  /** 服务端导出进行中:按钮转圈、不可再点。 */
  busy?: boolean;
  /** 没有可导出的数据等情况。 */
  disabled?: boolean;
  /** 缺省 `outline`。 */
  variant?: ButtonProps["variant"];
  /** 缺省 `md`。 */
  size?: ButtonSize;
  labels?: Partial<ExportChooserLabels>;
  locale?: UiLocale;
  /** 触发按钮 `${testId}`;菜单 `-menu`,两项 `-page` / `-all`(只剩一项时即为按钮本身 `${testId}`)。 */
  testId?: string;
}

/**
 * - `onExportPage`:导出当前页,宿主用 `rowsToCsv` + `triggerBrowserDownload` 在浏览器里生成 CSV。
 * - `onExportAll`:导出全部,宿主发起服务端导出(返回文件或签名链接)。
 */
export type ExportChooserProps = ExportChooserBaseProps & ExportScopeProps;

interface ExportItem {
  key: ExportScope;
  label: string;
  hint?: string;
  onSelect: () => void;
  testId?: string;
}

function exportItems(props: ExportChooserProps, labels: ExportChooserLabels, numberLocale: string): ExportItem[] {
  const items: ExportItem[] = [];
  if (props.onExportPage) items.push({ key: "page", label: labels.exportPage, hint: countHint(labels.rowCount, props.pageCount, numberLocale), onSelect: props.onExportPage, testId: partId(props.testId, "page") });
  if (props.onExportAll) items.push({ key: "all", label: labels.exportAll, hint: countHint(labels.rowCount, props.total, numberLocale), onSelect: props.onExportAll, testId: partId(props.testId, "all") });
  const shown: readonly ExportScope[] = props.scopes ?? ["page", "all"];
  return items.filter((item) => shown.includes(item.key));
}

function countHint(template: string, count: number | undefined, locale: string): string | undefined {
  if (count === undefined) return undefined;
  return template.replace("{count}", count.toLocaleString(locale));
}

/**
 * 导出选择:「导出 ▾」→ 导出当前页(前端 CSV)/ 导出全部(服务端)。条数提示可选。
 * `scopes` 只留一项时是普通按钮(文字即该项,如「导出当前页」),同样支持 `busy` / `disabled`。
 * 服务端导出进行中(`busy`)按钮转圈、不可再点;结果(文件 / 签名链接 / 失败)由宿主处理,
 * 移动端内置 WebView 拿到签名链接后交给 `DownloadLinkDialog`。
 * 外网模式(`PublicZoneProvider zone="public"`)不渲染(导出在外网不可用)。
 */
export function ExportChooser(props: ExportChooserProps) {
  const { variant = "outline", size = "md", testId } = props;
  const hidden = usePublicZone();
  const labels = useDefaultLabels(EXPORT_CHOOSER_LABEL_CATALOG, props.labels, props.locale);
  const numberLocale = resolveUiLocale(props.locale, useUiLocale());
  const items = exportItems(props, labels, numberLocale);
  if (hidden) return null;
  if (items.length === 1) {
    const [only] = items;
    return (
      <Button variant={variant} size={size} disabled={props.disabled} busy={props.busy} onClick={only.onSelect} testId={testId}>
        {props.busy ? labels.busy : only.label}
      </Button>
    );
  }
  return (
    // busy 与空闲是同一个 MenuButton(只切 busy),触发元素不重建,键盘焦点与读屏位置不丢
    <MenuButton items={items} variant={variant} size={size} disabled={props.disabled} busy={props.busy} locale={props.locale} testId={testId}>
      {props.busy ? labels.busy : labels.trigger}
    </MenuButton>
  );
}
