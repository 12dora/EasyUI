"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { InlineNotice } from "../primitives/inline-notice";
import { Button } from "../primitives/button";
import { Skeleton } from "../primitives/skeleton";
import type { UiLocale } from "../label-locale";
import { useElementSize } from "../primitives/use-element-size";
import { useDefaultLabels } from "../use-default-labels";
import { clampPage } from "./pdf-model";
import { PdfContinuousPages, PdfPageView, type PdfTextLayerOptions } from "./pdf-continuous";
import { PdfFindBar } from "./pdf-find-bar";
import { PDF_PREVIEW_LABEL_CATALOG, type PdfPreviewLabels } from "./pdf-preview-labels";
import type { PdfPageHit } from "./pdf-text-layer";
import { PdfThumbnails } from "./pdf-thumbnails";
import { PdfToolbar } from "./pdf-toolbar";
import type { PdfjsLike, PdfjsPage, PdfjsResourceOptions, PdfSource } from "./pdfjs-like";
import { usePdfDocument } from "./use-pdf-document";
import { usePageSizes, useUnboundedViewportWarning } from "./use-pdf-pages";
import { usePdfFind } from "./use-pdf-find";
import { isFullscreenKey, usePdfFullscreen, type PdfFullscreen } from "./use-pdf-fullscreen";
import { useFirstDraw, useReachedEnd, useSwipePaging } from "./use-pdf-reading";
import { documentOf, pageNavigator, pdfjsOf, pdfKeyHandler, usePageState, useFailure, useZoomedPage } from "./use-pdf-preview-state";
import { partId } from "../primitives/test-id";
import { isTypingTarget } from "../primitives/typing-target";

export interface PdfPreviewActionsContext {
  page: number;
  /** 文档未就绪时为 0。 */
  numPages: number;
}

/** `page`:一次一页(缺省,翻页 / 横滑);`continuous`:全部页上下连续滚动。 */
export type PdfScrollMode = "page" | "continuous";

export interface PdfPreviewProps {
  source: PdfSource;
  /** 宿主注入的 pdf.js 加载器,如 `() => import("pdfjs-dist/legacy/build/pdf.mjs")`。库不依赖 pdfjs-dist。 */
  loadPdfjs: () => Promise<PdfjsLike>;
  /** 给了就写入 `GlobalWorkerOptions.workerSrc`(值变化才写)。 */
  workerSrc?: string;
  /** pdf.js 资源地址(`wasmUrl` / `cMapUrl` + `cMapPacked` / `standardFontDataUrl` / `iccUrl`):扫描件的 JBIG2 / JPEG 2000 图像与中日韩字体靠它们才能画出来。 */
  resources?: PdfjsResourceOptions;
  /** 受控页码(从 1 起);与 `onPageChange` 配对。 */
  page?: number;
  defaultPage?: number;
  onPageChange?: (page: number) => void;
  /** 翻页方式,缺省 `page`。`continuous` 只画视口附近的页,滚动时更新页码。 */
  scrollMode?: PdfScrollMode;
  /** 文本层(pdf.js `TextLayer`,透明文字盖在画布上):可选中、复制。缺省 false;`find` 打开时自动开启。 */
  textLayer?: boolean;
  /** 查找(工具栏「查找」、Ctrl/⌘+F):命中计数、上一个 / 下一个(Enter / Shift+Enter、F3 / Shift+F3)、不区分大小写与全角半角、中文忽略字间空白。缺省 false。 */
  find?: boolean;
  /** 打开即带入的查询词(如检索关键词):自动打开查找并定位到第 1 处。给了即视为 `find`。 */
  initialQuery?: string;
  /** 内容区左侧页面缩略图栏(外框窄于 640px 时不显示)。缺省 false。 */
  thumbnails?: boolean;
  /**
   * 工具栏「全屏」按钮与单按 `f`(焦点在外框内、不在输入框里):外框进入浏览器全屏,铺满屏幕、内容区占满剩余高度,
   * 适合宽度随之重算;Esc 由浏览器退出。浏览器不支持元素全屏(`document.fullscreenEnabled` 为 false,如 iPhone)时不显示。
   * 缺省 true;宿主自己管全屏(或外框已在全屏页里)时给 false。
   */
  fullscreen?: boolean;
  /** 工具栏右侧动作(下载、新窗口打开等),宿主自备按钮 / 链接。 */
  renderActions?: (context: PdfPreviewActionsContext) => ReactNode;
  /** 文档打开或页面渲染失败(如签名地址过期)。 */
  onError?: (error: unknown) => void;
  /** 打开的文档第一次画出页面时调(每份打开的文档一次,重试重开后重新计),如此后才放开「确认」;之后再失败走 `onError`。 */
  onReady?: () => void;
  /** 翻到最后一页时调一次(每份打开的文档一次,单页文档打开即调),如标记「已读完」。 */
  onReachedEnd?: () => void;
  /**
   * 占满父容器剩余高度(`flex-1 min-h-0`,非 flex 的定高父容器下取 `h-full`),内容区在其中滚动。父容器须定高
   * (如 `WorkspaceFrame kind="fill"`、`flex h-full flex-col`、`DetailPageTemplate fill` 的页签)。缺省 false:高度由 `className` 给。
   */
  fill?: boolean;
  labels?: Partial<PdfPreviewLabels>;
  locale?: UiLocale;
  /** 外框(可聚焦的 `role="region"`)的读屏名称;缺省 `labels.previewLabel`。 */
  "aria-label"?: string;
  /** 外框尺寸由宿主给(如 `h-[70vh]`);内容区在其中滚动。`fill` 时不必给高度。 */
  className?: string;
  /**
   * 根 `${testId}`;工具栏 `-toolbar`,翻页 `-prev` `-next` `-counter`,缩放 `-zoom-out` `-zoom` `-zoom-in` `-fit`,
   * 宿主动作 `-actions`,全屏 `-fullscreen`,内容区 `-viewport`,画布 `-page`,加载 `-loading`,失败 `-error`,重试 `-retry`;
   * 查找 `-find` `-find-bar` `-find-input` `-find-counter` `-find-prev` `-find-next` `-find-close`;
   * 连续滚动 `-pages` `-slot-<页>` `-page-<页>`;缩略图 `-thumbnails` `-thumb-<页>`。不给则整组不写 test id。
   */
  testId?: string;
}

/** 缩略图栏只在外框不窄于这个宽度时显示(否则正文太窄)。 */
const THUMBNAILS_MIN_WIDTH = 640;
const NO_HITS: readonly PdfPageHit[] = [];
const noPageHits = () => NO_HITS;

const ROOT_CLASS =
  "flex min-h-0 flex-col overflow-hidden rounded-[var(--radius-surface)] border border-hairline bg-paper " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))] " +
  // 全屏时浏览器把外框撑满屏幕(UA 的 :fullscreen 尺寸带 !important):去圆角边框,底色用主题表面,不露出黑色 ::backdrop。
  "data-[fullscreen=true]:rounded-none data-[fullscreen=true]:border-0 data-[fullscreen=true]:bg-paper";
/** 定高外框内的内容区缺省至少 20rem;`fill` 时高度全由父容器分配,不再设下限。 */
const VIEWPORT_CLASS = "flex-1 overflow-auto bg-paper-deep p-4";

/**
 * `fill`:纵向 flex 父容器里按 `flex-1` 分配剩余高度;父容器不是 flex、但本身定高时由 `h-full` 取满。两条路径都不让
 * 外框按内容(连续模式下是整份文档)长高 —— 父容器既非 flex 又不定高时 `h-full` 不生效,开发期仍有视口过高告警。
 */
const FILL_CLASS = "h-full flex-1 self-stretch";

/** 外框属性:可聚焦区域 + 名称、尺寸类、加载中。 */
function frameAttributes(props: PdfPreviewProps, labels: PdfPreviewLabels, busy: boolean, fullscreen: boolean) {
  const fill = props.fill === true;
  return {
    role: "region",
    "aria-label": props["aria-label"] ?? labels.previewLabel,
    "aria-busy": busy,
    tabIndex: 0,
    className: [ROOT_CLASS, fill ? FILL_CLASS : "", props.className ?? ""].filter(Boolean).join(" "),
    "data-part": "pdf-preview",
    "data-fill": fill ? "" : undefined,
    "data-fullscreen": fullscreen ? "true" : undefined,
  };
}

function viewportClass(props: PdfPreviewProps, continuous: boolean, inRow: boolean): string {
  return [VIEWPORT_CLASS, props.fill ? "min-h-0" : "min-h-80", continuous ? "relative" : "", inRow ? "min-w-0" : ""].filter(Boolean).join(" ");
}

/** 文档、页码、缩放、失败:单页与连续滚动共用的阅读状态。 */
function usePreviewCore(props: PdfPreviewProps, viewportRef: RefObject<HTMLDivElement | null>) {
  const [attempt, setAttempt] = useState(0);
  const [rawPage, setPage] = usePageState(props.page, props.defaultPage ?? 1, props.onPageChange);
  const { width } = useElementSize(viewportRef);
  const documentState = usePdfDocument({ source: props.source, loadPdfjs: props.loadPdfjs, workerSrc: props.workerSrc, resources: props.resources, attempt });
  const { failed, fail } = useFailure(documentState, attempt, props.onError);
  const doc = failed ? null : documentOf(documentState);
  const numPages = doc ? doc.numPages : 0;
  const page = clampPage(rawPage, numPages);
  const continuous = props.scrollMode === "continuous";
  const sizes = usePageSizes(doc, continuous || props.thumbnails === true, fail);
  const view = useZoomedPage(doc, page, width, fail, continuous ? sizes.maxWidth : 0);
  const goTo = pageNavigator(page, numPages, setPage);
  const retry = () => setAttempt((value) => value + 1);
  return { doc, pdfjs: doc ? pdfjsOf(documentState) : null, numPages, page, view, sizes, goTo, failed, fail, retry };
}

type PreviewCore = ReturnType<typeof usePreviewCore>;

/** 查找:状态 + 打开即聚焦查找框 + 关闭后焦点回外框。 */
function useFindUi(props: PdfPreviewProps, core: PreviewCore, rootRef: RefObject<HTMLDivElement | null>) {
  const enabled = props.find === true || props.initialQuery !== undefined;
  const find = usePdfFind({ doc: core.doc, enabled, initialQuery: props.initialQuery, onNavigate: core.goTo });
  const inputRef = useRef<HTMLInputElement>(null);
  const revealHandled = useRef(0);
  const [focusRequest, setFocusRequest] = useState(0);
  useEffect(() => {
    if (focusRequest === 0) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusRequest]);
  const openFind = () => {
    find.setOpen(true);
    setFocusRequest((value) => value + 1);
  };
  const closeFind = () => {
    find.setOpen(false);
    rootRef.current?.focus();
  };
  return { enabled, find, inputRef, openFind, closeFind, revealHandled };
}

type FindUi = ReturnType<typeof useFindUi>;

function textLayerOptions(props: PdfPreviewProps, core: PreviewCore, findUi: FindUi): PdfTextLayerOptions | null {
  if (!core.pdfjs || !(props.textLayer === true || findUi.enabled)) return null;
  const { find } = findUi;
  const showHits = findUi.enabled && find.open;
  return {
    pdfjs: core.pdfjs,
    pageHits: showHits ? find.pageHits : noPageHits,
    activeIndex: showHits && find.revealed ? find.index : -1,
    revealSeq: find.revealSeq,
    revealHandled: findUi.revealHandled,
  };
}

function isFindShortcut(event: KeyboardEvent<HTMLElement>): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "f";
}

/** 单按 `f` 切换全屏:浏览器支持、`fullscreen` 未关、焦点不在输入框里。 */
function isFullscreenShortcut(event: KeyboardEvent<HTMLElement>, fullscreen: PdfFullscreen): boolean {
  return fullscreen.available && !event.repeat && isFullscreenKey(event) && !isTypingTarget(event.target);
}

/** 只处理外框自己 DOM 内产生、且没被里层处理过的按键:门户(宿主动作里的对话框 / 菜单)的按键会沿 React 树冒泡上来,不算。 */
function isOwnKey(event: KeyboardEvent<HTMLElement>): boolean {
  return !event.defaultPrevented && event.target instanceof Node && event.currentTarget.contains(event.target);
}

/** 外框键盘:查找快捷键(Ctrl/⌘+F、F3 / Shift+F3)与全屏(`f`)在前,其余翻页 / 缩放。 */
function previewKeyHandler(core: PreviewCore, findUi: FindUi, fullscreen: PdfFullscreen) {
  const base = pdfKeyHandler(core.doc !== null, {
    prev: () => core.goTo(core.page - 1),
    next: () => core.goTo(core.page + 1),
    zoomIn: () => core.view.zoomBy("in"),
    zoomOut: () => core.view.zoomBy("out"),
  });
  return (event: KeyboardEvent<HTMLElement>) => {
    if (!isOwnKey(event)) return;
    if (findUi.enabled && core.doc && isFindShortcut(event)) {
      event.preventDefault();
      findUi.openFind();
    } else if (findUi.enabled && findUi.find.open && event.key === "F3") {
      event.preventDefault();
      findUi.find.step(event.shiftKey ? -1 : 1);
    } else if (isFullscreenShortcut(event, fullscreen)) {
      event.preventDefault();
      fullscreen.toggle();
    } else {
      base(event);
    }
  };
}

interface BodyProps {
  props: PdfPreviewProps;
  core: PreviewCore;
  labels: PdfPreviewLabels;
  text: PdfTextLayerOptions | null;
  viewportRef: RefObject<HTMLDivElement | null>;
}

function PreviewBody({ props, core, labels, text, viewportRef }: BodyProps) {
  const testId = props.testId;
  const onDrawn = useFirstDraw(core.doc, props.onReady);
  if (core.failed) {
    const retry = (
      <Button variant="outline" size="sm" onClick={core.retry} testId={partId(testId, "retry")}>
        {labels.retry}
      </Button>
    );
    return <InlineNotice tone="error" message={labels.failed} action={retry} className="mx-auto max-w-md" testId={partId(testId, "error")} />;
  }
  if (!core.doc) {
    return (
      <div role="status" aria-label={labels.loading} className="mx-auto w-full max-w-3xl" data-test-id={partId(testId, "loading")}>
        <Skeleton shape="rect" height={480} radius="surface" />
      </div>
    );
  }
  if (props.scrollMode === "continuous") {
    const shared = { labels, text, testId, viewportRef, sizes: core.sizes, onError: core.fail, onDrawn };
    return <PdfContinuousPages doc={core.doc} page={core.page} onPage={core.goTo} cssScale={core.view.cssScale} {...shared} />;
  }
  const pageProxy: PdfjsPage | null = core.view.pageProxy;
  return <PdfPageView page={pageProxy} pageNumber={core.page} cssScale={core.view.cssScale} labels={labels} text={text} testId={partId(testId, "page")} onError={core.fail} onDrawn={onDrawn} />;
}

/** 版式:连续滚动、缩略图栏(外框够宽才显示)、占位尺寸。 */
function usePreviewLayout(props: PdfPreviewProps, core: PreviewCore, rootRef: RefObject<HTMLDivElement | null>) {
  const wantsThumbs = props.thumbnails === true;
  const continuous = props.scrollMode === "continuous";
  const { width } = useElementSize(rootRef, { enabled: wantsThumbs, fallback: { width: THUMBNAILS_MIN_WIDTH, height: 0 } });
  const thumbs = wantsThumbs && core.doc !== null && width >= THUMBNAILS_MIN_WIDTH;
  return { continuous, wantsThumbs, thumbs };
}

type PreviewLayout = ReturnType<typeof usePreviewLayout>;

function PreviewToolbar({ props, core, labels, findUi, fullscreen }: { props: PdfPreviewProps; core: PreviewCore; labels: PdfPreviewLabels; findUi: FindUi; fullscreen: PdfFullscreen }) {
  const { find } = findUi;
  const toggle = { open: find.open, onToggle: () => (find.open ? findUi.closeFind() : findUi.openFind()) };
  return (
    <PdfToolbar
      labels={labels}
      testId={props.testId}
      numPages={core.numPages}
      page={core.page}
      percent={core.view.percent}
      fit={core.view.fit}
      canZoomIn={core.view.canZoomIn}
      canZoomOut={core.view.canZoomOut}
      onPage={core.goTo}
      onZoom={core.view.zoomBy}
      onFit={core.view.fitWidth}
      find={findUi.enabled ? toggle : null}
      fullscreen={fullscreen.available ? { active: fullscreen.active, onToggle: fullscreen.toggle } : null}
      actions={props.renderActions?.({ page: core.page, numPages: core.numPages })}
    />
  );
}

/** 内容区(+ 左侧缩略图栏)。单页模式内容区接触屏横滑翻页。 */
function PreviewMain({ props, core, labels, layout, text, viewportRef }: { props: PdfPreviewProps; core: PreviewCore; labels: PdfPreviewLabels; layout: PreviewLayout; text: PdfTextLayerOptions | null; viewportRef: RefObject<HTMLDivElement | null> }) {
  const swipe = useSwipePaging(viewportRef, core.doc !== null && !layout.continuous, (direction) => core.goTo(core.page + (direction === "prev" ? -1 : 1)));
  useUnboundedViewportWarning(viewportRef, (layout.continuous || layout.thumbs) && core.sizes.base.width > 0);
  const viewport = (
    <div ref={viewportRef} className={viewportClass(props, layout.continuous, layout.wantsThumbs)} {...(layout.continuous ? {} : swipe)} data-part="pdf-viewport" data-test-id={partId(props.testId, "viewport")}>
      <PreviewBody props={props} core={core} labels={labels} text={text} viewportRef={viewportRef} />
    </div>
  );
  if (!layout.wantsThumbs) return viewport;
  // 要缩略图时固定两栏结构:缩略图栏随文档就绪 / 外框宽度出现消失,内容区节点不换(尺寸观察、滚动位置都在它上面)。
  return (
    <div className="flex min-h-0 flex-1" data-part="pdf-body">
      {layout.thumbs && core.doc ? (
        <PdfThumbnails doc={core.doc} page={core.page} onPage={core.goTo} sizes={core.sizes} labels={labels} testId={props.testId} onError={core.fail} />
      ) : null}
      {viewport}
    </div>
  );
}

/**
 * PDF 预览外框:画布 + 工具栏(翻页 / 缩放 / 适合宽度 / 查找 / 宿主动作),可选文本层、查找栏、连续滚动、缩略图栏。
 * 键盘:PageUp/PageDown(←/→)翻页,+/- 缩放,Ctrl/⌘+F 查找,f 全屏;触屏:单页模式内容区左右横滑翻页。
 * 缺省适合宽度(`useElementSize` 跟随内容区宽度)。pdf.js 由宿主注入,库只按 `PdfjsLike` 结构调用。
 * 新增能力(`textLayer` / `find` / `initialQuery` / `scrollMode` / `thumbnails`)缺省全关,与旧版行为一致。
 */
export function PdfPreview(props: PdfPreviewProps) {
  const labels = useDefaultLabels(PDF_PREVIEW_LABEL_CATALOG, props.labels, props.locale);
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const core = usePreviewCore(props, viewportRef);
  const layout = usePreviewLayout(props, core, rootRef);
  const findUi = useFindUi(props, core, rootRef);
  const fullscreen = usePdfFullscreen(rootRef, props.fullscreen !== false);
  useReachedEnd(core.doc, core.page, props.onReachedEnd);
  const text = textLayerOptions(props, core, findUi);
  return (
    <div ref={rootRef} {...frameAttributes(props, labels, !core.doc && !core.failed, fullscreen.active)} onKeyDown={previewKeyHandler(core, findUi, fullscreen)} data-test-id={props.testId}>
      <PreviewToolbar props={props} core={core} labels={labels} findUi={findUi} fullscreen={fullscreen} />
      {findUi.enabled && findUi.find.open ? <PdfFindBar labels={labels} testId={props.testId} find={findUi.find} inputRef={findUi.inputRef} onClose={findUi.closeFind} /> : null}
      <PreviewMain props={props} core={core} labels={labels} layout={layout} text={text} viewportRef={viewportRef} />
    </div>
  );
}
