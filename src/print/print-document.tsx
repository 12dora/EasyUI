"use client";

import { useCallback, useRef, type ReactNode } from "react";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { PRINT_LABEL_CATALOG, type PrintLabels } from "./print-labels";
import { PrintToolbar, type PrintToolbarBack } from "./print-toolbar";
import { useAutoPrint, usePrintDocumentChrome } from "./use-print-document";
import { useSheetFit } from "./use-sheet-fit";

/** 纸张方向:A4 竖版 / 横版。 */
export type PrintOrientation = "portrait" | "landscape";

/**
 * 纸面形态:
 * - `document`(缺省):文档头(标题 / 副标题)+ 页边距 16mm × 14mm + 页眉标题 + 页脚页码,长内容自然分页;纸面内强制黑字。
 * - `sheet`:整张纸交给内容(证书、奖状、标签):无文档头、页边距 0、不印页眉页脚、只印一页,
 *   超出一页的部分裁掉;不强制配色,内容自带底图与颜色(打印时按原色印)。
 */
export type PrintVariant = "document" | "sheet";

type PrintVariantProps =
  | {
      variant?: "document";
      subtitle?: ReactNode;
    }
  | {
      variant: "sheet";
      /** 纸面形态 `sheet` 没有文档头。 */
      subtitle?: never;
    };

export type PrintDocumentProps = PrintVariantProps & PrintDocumentBaseProps;

interface PrintDocumentBaseProps {
  title: string;
  /** 缺省 `portrait`。横版走具名页 `export-doc-landscape` / `print-sheet-landscape`,屏幕预览纸宽 297mm。 */
  orientation?: PrintOrientation;
  /** 数据已渲染完毕;变为 true 后等字体与图片落定再自动打印一次。 */
  ready: boolean;
  children: ReactNode;
  /** 根 `testId`;纸面 `${testId}-sheet`,工具栏见 PrintToolbar。 */
  testId: string;
  labels?: Partial<PrintLabels>;
  locale?: UiLocale;
  /** 默认 true:就绪后自动弹一次打印框(URL `autoprint=0` 时仍跳过)。 */
  autoPrint?: boolean;
  /** 不给 `back` 时是否渲染「关闭」,默认 true。 */
  close?: boolean;
  /** 「关闭」的替换动作(WebView 关页接口),见 PrintToolbar。 */
  onClose?: () => void;
  /** 缺省关闭动作关不掉、也没有历史可后退时跳转的地址。 */
  closeHref?: string;
  back?: PrintToolbarBack;
  /** 工具栏「打印」左侧的额外操作。 */
  toolbarExtra?: ReactNode;
  /**
   * 工具栏与纸面之间的屏幕提示(如「已撤销」「草稿」的 Alert),与纸面同宽,打印时不印。
   * 根元素 `${testId}-notice`。
   */
  notice?: ReactNode;
}

function DocumentHead({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="eui-print-head">
      <h1 className="eui-print-title">{title}</h1>
      {subtitle ? <div className="eui-print-subtitle eui-print-muted">{subtitle}</div> : null}
    </header>
  );
}

/**
 * A4 打印文档(样式见 `@easy-enterprise/ui/print.css`),竖版 / 横版,文档 / 整张纸面两种形态。
 *
 * 屏幕:顶部工具栏 + 灰底画布上居中一张白纸(竖 210mm / 横 297mm),内边距与打印页边距一致,所见即所印。
 * 打印:工具栏隐藏,去掉画布与阴影,版面走具名页(`export-doc` / `export-doc-landscape` / `print-sheet` /
 * `print-sheet-landscape`),宿主不必自写 `@page` 与 `!important` 打印复位。
 * 纸面固定白底(不读主题令牌),深色主题下预览与打印一致。
 * 窄屏:`document` 形态纸面随宽度重排;`sheet` 形态整张纸等比缩小到画布宽度(占位高度同步缩小),不横向滚动,打印版面不变。
 */
export function PrintDocument(props: PrintDocumentProps) {
  const { title, subtitle, variant = "document", orientation = "portrait", ready, children, testId, labels: labelsProp, locale, autoPrint = true, toolbarExtra, notice, ...closing } = props;
  const labels = useDefaultLabels(PRINT_LABEL_CATALOG, labelsProp, locale);
  usePrintDocumentChrome(title, labels.pageCounter);
  const sheet = variant === "sheet";
  const sheetRef = useRef<HTMLElement | null>(null);
  const fit = useSheetFit(sheet);
  const fitSheetRef = fit.sheetRef;
  const attachSheet = useCallback(
    (element: HTMLElement | null) => {
      sheetRef.current = element;
      fitSheetRef(element);
    },
    [fitSheetRef],
  );
  useAutoPrint(autoPrint && ready, sheetRef);
  return (
    <div className="eui-print-doc" data-part="print-document" data-variant={variant} data-orientation={orientation} data-test-id={testId}>
      <PrintToolbar title={title} ready={ready} testId={testId} labels={labels} {...closing} sheetRef={sheetRef} extra={toolbarExtra} />
      {notice ? (
        <div className="eui-print-notice" data-print-hide="" data-test-id={`${testId}-notice`}>
          {notice}
        </div>
      ) : null}
      <div ref={fit.canvasRef} className="eui-print-canvas">
        <div className="eui-print-fit" data-fit={fit.fit} style={fit.style} data-test-id={`${testId}-fit`}>
          <article
            ref={attachSheet}
            className="eui-print-sheet"
            aria-label={sheet ? title : undefined}
            aria-busy={ready ? undefined : true}
            data-test-id={`${testId}-sheet`}
          >
            {sheet ? null : <DocumentHead title={title} subtitle={subtitle} />}
            {children}
          </article>
        </div>
      </div>
    </div>
  );
}
