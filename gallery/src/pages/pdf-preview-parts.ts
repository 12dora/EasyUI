import type { PdfjsDocument, PdfjsLike, PdfjsPage, PdfjsTextLayerParams, PdfjsViewport } from "@easy-enterprise/ui/pdf";

/*
 * 带文字的假 pdf.js(陈列站不装 pdfjs-dist):画布上画专利正文(虚构的 CN000000001A),
 * `getTextContent` 给出同样的文字项,`TextLayer` 把每行画成透明 span,位置与画布上的字对齐,
 * 文本层可选中、查找高亮可见。真实宿主传 `() => import("pdfjs-dist/legacy/build/pdf.mjs")`。
 */

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN_X = 60;
const FIRST_LINE = 96;
const LINE_GAP = 24;
const FONT_SIZE = 12;

const PAGES: readonly (readonly string[])[] = [
  [
    "CN 000000001 A",
    "一种高导热热管散热器及其制备方法",
    "摘要",
    "本发明公开了一种高导热热管散热器及其制备方法。",
    "采用烧结铜粉与微沟槽复合毛细芯结构，结合超薄均热板",
    "真空回流焊接工艺，使热管散热器等效导热系数显著提升。",
  ],
  [
    "权利要求书",
    "1. 一种高导热热管散热器的制备方法，其特征在于，",
    "包括以下步骤：S1、在紫铜管内壁烧结复合毛细芯；",
    "S2、灌注去离子工作液并抽真空封口；S3、与鳍片焊接。",
    "2. 根据权利要求1所述的制备方法，其特征在于，步骤S1中",
    "烧结温度为800℃~900℃，保温时间为1h~2h。",
  ],
  [
    "说明书",
    "【0001】本发明属于电子设备热管理技术领域，具体涉及一种",
    "高导热热管散热器。",
    "【0002】传统热管散热器在高热流密度工况下易发生烧干，",
    "传热极限偏低，难以满足高功耗芯片（Heat Pipe Radiator）的需求。",
  ],
  [
    "【0004】实施例1：取外径6mm紫铜管，内壁装填粒径80μm铜粉，",
    "在保护气氛中升温至850℃，保温烧结1.5h后灌注工作液。",
    "【0005】按标准热阻测试方法测得，满载温升降低18%。",
  ],
];

interface DemoTextItem {
  str: string;
  hasEOL: boolean;
  /** 基线位置(pt)。 */
  x: number;
  y: number;
}

function itemsOf(pageNumber: number): DemoTextItem[] {
  return (PAGES[pageNumber - 1] ?? []).map((str, line) => ({ str, hasEOL: true, x: MARGIN_X, y: FIRST_LINE + line * LINE_GAP }));
}

function draw(context: CanvasRenderingContext2D, pageNumber: number, viewport: PdfjsViewport) {
  const ratio = viewport.width / PAGE_WIDTH;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, viewport.width, viewport.height);
  context.fillStyle = "#1f2937";
  context.font = `${FONT_SIZE * ratio}px sans-serif`;
  context.textAlign = "left";
  for (const item of itemsOf(pageNumber)) context.fillText(item.str, item.x * ratio, item.y * ratio);
  context.fillStyle = "#6b7280";
  context.textAlign = "center";
  context.fillText(`${pageNumber} / ${PAGES.length}`, viewport.width / 2, viewport.height - 40 * ratio);
}

function textPage(pageNumber: number): PdfjsPage {
  return {
    getViewport: ({ scale }) => ({ width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale, scale }),
    render: ({ canvasContext, viewport }) => {
      let cancelled = false;
      const promise = new Promise<void>((resolve, reject) => {
        window.setTimeout(() => {
          if (cancelled) return reject(Object.assign(new Error("cancelled"), { name: "RenderingCancelledException" }));
          if (canvasContext) draw(canvasContext, pageNumber, viewport);
          resolve();
        }, 40);
      });
      return { promise, cancel: () => (cancelled = true) };
    },
    getTextContent: () => Promise.resolve({ items: itemsOf(pageNumber) }),
  };
}

/**
 * 同真实 pdf.js `TextLayer`:量字宽的画布挂在 document.body 末尾(class `hiddenCanvasElement`,整页共用一块)。
 * 库的文本层样式负责把它藏起来;几何巡检据此确认它不把整页撑出滚动。
 */
function ensureMeasureCanvas(): void {
  if (document.body.querySelector(":scope > canvas.hiddenCanvasElement")) return;
  const canvas = document.createElement("canvas");
  canvas.className = "hiddenCanvasElement";
  document.body.append(canvas);
}

/** 每个文字项一个透明 span:左上角按基线减去约 0.88 个字高,字号走文本层的 `--font-height`。 */
class DemoTextLayer {
  readonly textDivs: HTMLElement[] = [];
  private cancelled = false;

  constructor(private readonly params: PdfjsTextLayerParams) {}

  render(): Promise<void> {
    if (this.cancelled) return Promise.resolve();
    ensureMeasureCanvas();
    const content = this.params.textContentSource as { items: DemoTextItem[] };
    for (const item of content.items) {
      const span = document.createElement("span");
      span.textContent = item.str;
      span.style.left = `${(item.x / PAGE_WIDTH) * 100}%`;
      span.style.top = `${((item.y - FONT_SIZE * 0.88) / PAGE_HEIGHT) * 100}%`;
      span.style.fontFamily = "sans-serif";
      span.style.setProperty("--font-height", `${FONT_SIZE}px`);
      this.textDivs.push(span);
      this.params.container.append(span);
    }
    return Promise.resolve();
  }

  cancel(): void {
    this.cancelled = true;
  }
}

/** 4 页带文字的专利 PDF。 */
export function textPdfjs(): PdfjsLike {
  const doc: PdfjsDocument = { numPages: PAGES.length, getPage: (n) => Promise.resolve(textPage(n)) };
  return {
    getDocument: () => ({ promise: new Promise<PdfjsDocument>((resolve) => window.setTimeout(() => resolve(doc), 300)), destroy: () => undefined }),
    TextLayer: DemoTextLayer,
  };
}
