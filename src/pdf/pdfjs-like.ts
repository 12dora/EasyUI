/**
 * PdfPreview 对 pdf.js 的最小结构约定。库不依赖 `pdfjs-dist`:宿主注入加载器
 * (如 `() => import("pdfjs-dist/legacy/build/pdf.mjs")`),模块对象按结构满足下面的接口即可。
 * 全部用方法签名(参数双变),`pdfjs-dist` 4.x / 5.x 的模块对象可直接传入,不用写适配层
 * (`src/pdf/pdfjs-like.types.test.ts` 用 pdfjs-dist 5.7 的真实类型钉住)。
 */

/** `page.getViewport()` 的结果:CSS 尺寸由 scale 决定。文本层把它原样交回 `TextLayer`(pdf.js 的 `PageViewport`)。 */
export interface PdfjsViewport {
  width: number;
  height: number;
  /** pdf.js 有:文本层的 `--scale-factor`;缺省取调用时的 scale。 */
  scale?: number;
  /** pdf.js 5.x 有(PDF `UserUnit`);缺省 1。 */
  userUnit?: number;
}

/** `page.render()` 返回的渲染任务;翻页 / 缩放 / 卸载时 `cancel()`。 */
export interface PdfjsRenderTask {
  promise: Promise<unknown>;
  cancel(): void;
}

export interface PdfjsRenderParams {
  /** pdfjs 4.x 必填;5.x 可只给 `canvas`。 */
  canvasContext?: CanvasRenderingContext2D;
  /** pdfjs 5.x 声明为必填的 `HTMLCanvasElement | null`;这里可缺省、可为 null,两版的 `render` 都能对上。 */
  canvas?: HTMLCanvasElement | null;
  viewport: PdfjsViewport;
}

/** `page.getTextContent()` 的一项文字(标记内容项没有 `str`,文本层跳过它)。 */
export interface PdfjsTextItem {
  str: string;
  /** 本项之后换行。 */
  hasEOL?: boolean;
}

export interface PdfjsTextContent {
  items: readonly (PdfjsTextItem | { type: string })[];
}

export interface PdfjsPage {
  getViewport(params: { scale: number }): PdfjsViewport;
  render(params: PdfjsRenderParams): PdfjsRenderTask;
  /** 文本层与查找要用;缺了则不画文本层、查找不可用。 */
  getTextContent?(): Promise<PdfjsTextContent>;
}

export interface PdfjsTextLayerParams {
  /** PdfPreview 传 `getTextContent()` 的结果;`ReadableStream` 只为与 pdf.js 的签名对齐。 */
  textContentSource: PdfjsTextContent | ReadableStream;
  container: HTMLElement;
  viewport: PdfjsViewport;
}

/**
 * pdf.js 的 `TextLayer`(4.x / 5.x):每个有 `str` 的文字项在 `container` 里画一个透明 `<span>`,
 * 与画布上的字逐项对齐,可选中、复制、查找高亮。`textDivs[i]` 对应第 i 个有 `str` 的文字项。
 */
export interface PdfjsTextLayer {
  render(): Promise<unknown>;
  cancel(): void;
  readonly textDivs?: readonly HTMLElement[];
}

/**
 * `TextLayer` 构造器。参数写成 `never`:pdf.js 的构造参数要的是它自己的 `PageViewport` / `TextContent`,
 * 构造签名按逆变比较(方法那样的双变不适用于构造签名),结构接口无论怎么写都对不上真实的 `TextLayer` 类。
 * 实际交进去的就是 `getViewport()` / `getTextContent()` 的原样结果,形状见 `PdfjsTextLayerParams`。
 */
export type PdfjsTextLayerClass = new (params: never) => PdfjsTextLayer;

export interface PdfjsDocument {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfjsPage>;
}

export interface PdfjsLoadingTask {
  promise: Promise<PdfjsDocument>;
  /** 卸载 / 换文档时销毁(连带 worker 端资源)。 */
  destroy(): Promise<unknown> | void;
}

/** 文档来源:签名 URL,或宿主已取到的字节(受保护文件先 fetch 再传 `data`)。 */
export type PdfSource = { url: string } | { data: Uint8Array | ArrayBuffer };

/**
 * 交给 `getDocument` 的资源地址(宿主把 pdfjs-dist 的 `wasm/`、`cmaps/`、`standard_fonts/`、`iccs/` 当静态资源发布):
 * 扫描件常见的 JBIG2 / JPEG 2000 图像要 `wasmUrl` 才能解码(缺了整页空白);中日韩 CID 字体要 `cMapUrl` + `cMapPacked`。
 * 目录地址以 `/` 结尾。
 */
export interface PdfjsResourceOptions {
  wasmUrl?: string;
  cMapUrl?: string;
  cMapPacked?: boolean;
  standardFontDataUrl?: string;
  iccUrl?: string;
}

export interface PdfjsGetDocumentParams extends PdfjsResourceOptions {
  url?: string;
  data?: Uint8Array;
}

export interface PdfjsLike {
  getDocument(params: PdfjsGetDocumentParams): PdfjsLoadingTask;
  /** 给了 `workerSrc` 时由 PdfPreview 写入。 */
  GlobalWorkerOptions?: { workerSrc: string };
  /** 文本层(`textLayer` / `find` 用);pdfjs-dist 模块对象自带。缺了则只画画布。 */
  TextLayer?: PdfjsTextLayerClass;
}
