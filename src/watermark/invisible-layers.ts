/**
 * 隐水印覆盖层(按需分包,只经 `import()` 加载):一层固定铺满视口的节点,背景平铺编码砖(`./codec` 的
 * `renderOverlayTile`,中性基座上的零均值带通频域模板,不透明像素),经 `mix-blend-mode`(浅色 multiply / 深色 screen,见 `OVERLAY_BLEND`)
 * 与下面的页面(含 antd 弹层、对话框:覆盖层在最上层)混合:三个通道同样被压低 / 抬高一个基座再叠零均值的细密信号,没有色偏(可见性门禁见 codec/visibility.test.ts)。
 * 浏览器不支持 `mix-blend-mode` 时不挂(不透明层会盖住页面)。
 *
 * - 砖按设备像素渲染(`scale = devicePixelRatio`,宽 = round(砖边长 × scale)),`background-size` = 砖宽 / scale(CSS px),
 *   于是砖的 1 个像素恰好落在 1 个设备像素上,浏览器不重采样(小数 DPR 也成立,见 `tileImage`)。
 * - DPR 变化(浏览器缩放 / 拖到别的屏)经 `(resolution: Xdppx)` 媒体查询发现,重画砖并重新挂监听;深浅色或载荷变化由
 *   `use-invisible-watermark` 整层重建。
 * - 看门狗(与明水印共用 `layer-watchdog.ts`):覆盖层被移除记为 `removed`,被隐藏记为 `hidden`。
 *   发现异常时尝试使用同一张砖恢复覆盖层并回调 `onTamper`(同一原因在恢复前只报一次)。
 *   通过 DOM 观察器、页面可见性切换及周期性兜底复查(页面在后台时暂停)检测状态变化;多层共处时不互相触发,恢复后状态未变时不重复重建。
 * - 打印不印(watermark.css `.easy-watermark-invisible`,`@media print` 隐藏;隐水印只用于屏幕显示)。
 */
import { renderOverlayTile, type RgbaTile } from "./codec/field";
import { OVERLAY_BLEND, type CodecScheme, type CodecStyle } from "./codec/style";
import { LAYER_WATCHDOG_FALLBACK_MS, hiddenByComputedStyle, removedNode, startLayerWatchdog, type ObservedTarget } from "./layer-watchdog";
import type { WatermarkLayerError, WatermarkTamperReason } from "./types";

/** 覆盖层节点标记(测试与排错用)。 */
export const INVISIBLE_HOST_ATTRIBUTE = "data-easy-watermark-layer";

/** 挂不上 / 重画失败的类型化错误:`code` 见 `WatermarkLayerError`(`unsupported` 无 canvas 或不支持混合模式,`render` 编码或绘制失败)。 */
export class InvisibleLayerFailure extends Error implements WatermarkLayerError {
  readonly code: WatermarkLayerError["code"];
  readonly cause?: unknown;

  constructor(code: WatermarkLayerError["code"], cause?: unknown) {
    super(`invisible watermark layer: ${code}`);
    this.name = "InvisibleLayerFailure";
    this.code = code;
    this.cause = cause;
  }
}

export interface InvisibleLayerOptions {
  /** 24 位载荷数字(服务端给的,含 HMAC)。 */
  digits: string;
  /** 屏幕深浅色(浅色底压暗、深色底提亮,见 codec)。 */
  scheme: CodecScheme;
  /** 编码参数覆盖(只给陈列站水印实验室 / 测试用)。 */
  codecStyle?: CodecStyle;
  onTamper?: (reason: WatermarkTamperReason) => void;
  /** 换 DPR 后重画失败时回调(保留旧砖,仍可解码);首次挂载失败直接抛 `InvisibleLayerFailure`。 */
  onLayerError?: (error: WatermarkLayerError) => void;
}

export interface InvisibleLayer {
  destroy(): void;
}

/** 渲染好的砖:图片地址与平铺尺寸(CSS px)。 */
interface TileImage {
  url: string;
  width: number;
  height: number;
}

/**
 * 背景只给 `background-image` / `background-size`,混合模式按方案;其余写死并 `!important`。
 * 打印时由 watermark.css 隐藏。
 */
const HOST_STYLE =
  "position:fixed!important;inset:0!important;visibility:visible!important;opacity:1!important;" +
  "pointer-events:none!important;z-index:2147483647!important;margin:0!important;padding:0!important;" +
  "background-repeat:repeat!important;background-position:0 0!important;image-rendering:auto!important;";

/** 浏览器支持混合模式(没有 `CSS.supports` 的环境按支持处理:现代引擎都支持)。 */
export function blendSupported(): boolean {
  if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return true;
  return CSS.supports("mix-blend-mode", "multiply") && CSS.supports("mix-blend-mode", "screen");
}

function pixelRatio(): number {
  const ratio = typeof window === "undefined" ? 1 : window.devicePixelRatio;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}

/**
 * 砖 → PNG data URL。砖宽 = round(tilePx × scale) 设备像素,平铺尺寸 = 砖宽 / scale CSS px:
 * 浏览器把它换回设备像素正好是砖宽(1:1,不重采样);砖边长 × DPR 为整数时(1 / 1.25 / 1.5 / 1.75 / 2 / 3)就等于 tilePx。
 * 像素不透明,经 canvas 存取不失真。
 */
function tileImage(tile: RgbaTile, scale: number): TileImage {
  const canvas = document.createElement("canvas");
  canvas.width = tile.width;
  canvas.height = tile.height;
  const context = canvas.getContext("2d");
  if (!context) throw new InvisibleLayerFailure("unsupported", new Error("canvas unavailable"));
  const image = context.createImageData(tile.width, tile.height);
  image.data.set(tile.data);
  context.putImageData(image, 0, 0);
  return { url: canvas.toDataURL("image/png"), width: tile.width / scale, height: tile.height / scale };
}

function renderImage({ digits, scheme, codecStyle }: InvisibleLayerOptions): TileImage {
  const scale = pixelRatio();
  let tile: RgbaTile;
  try {
    tile = renderOverlayTile(digits, { scheme, scale, style: codecStyle });
  } catch (cause) {
    throw new InvisibleLayerFailure("render", cause);
  }
  return tileImage(tile, scale);
}

function applyImage(host: HTMLElement, image: TileImage): void {
  host.style.setProperty("background-image", `url("${image.url}")`, "important");
  host.style.setProperty("background-size", `${image.width}px ${image.height}px`, "important");
}

function createHost(image: TileImage, scheme: CodecScheme): HTMLElement {
  const host = document.createElement("div");
  host.setAttribute(INVISIBLE_HOST_ATTRIBUTE, "overlay");
  host.setAttribute("aria-hidden", "true");
  host.className = "easy-watermark-invisible";
  host.style.cssText = HOST_STYLE;
  host.style.setProperty("mix-blend-mode", OVERLAY_BLEND[scheme], "important");
  applyImage(host, image);
  document.body.appendChild(host);
  return host;
}

function hiddenByStyle(element: Element, scheme: CodecScheme): boolean {
  // 混合模式取不到(空串)不算被改
  const blend = getComputedStyle(element).mixBlendMode;
  const blendChanged = blend !== undefined && blend !== "" && blend !== OVERLAY_BLEND[scheme];
  return hiddenByComputedStyle(element) || blendChanged;
}

/** 覆盖层的篡改情况;完好返回 null。 */
export function layerTamper(host: HTMLElement, scheme: CodecScheme): WatermarkTamperReason | null {
  const background = host.style.backgroundImage;
  if (!host.isConnected || background === "" || background === "none") return "removed";
  return hiddenByStyle(host, scheme) ? "hidden" : null;
}

/** 观察目标:覆盖层自身的 style / class、body 的直接子节点(覆盖层被删)、head 里样式的增删与改写。 */
function invisibleTargets(host: HTMLElement): ObservedTarget[] {
  return [
    [host, { attributes: true, attributeFilter: ["style", "class"] }],
    [document.body, { childList: true }],
    [document.head, { childList: true, subtree: true, characterData: true }],
  ];
}

/** 监听设备像素比变化:命中后按新 DPR 重新挂 `(resolution: Xdppx)` 查询再回调。返回撤监听。 */
function watchPixelRatio(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  let media: MediaQueryList | null = null;
  const handle = () => {
    arm();
    onChange();
  };
  const arm = () => {
    media?.removeEventListener?.("change", handle);
    media = window.matchMedia(`(resolution: ${pixelRatio()}dppx)`);
    media.addEventListener?.("change", handle);
  };
  arm();
  return () => media?.removeEventListener?.("change", handle);
}

/**
 * 挂上覆盖层并启动看门狗与 DPR 监听;返回的 `destroy` 撤掉一切。首次渲染失败抛 `InvisibleLayerFailure`,不留节点:
 * 无 canvas / 不支持混合模式 = `unsupported`,编码失败(含载荷不合法:长度 / 版本不对,`WatermarkPayloadError`)= `render`;都不算篡改。
 * DPR 变化后重画失败时保留旧砖(仍可解码,只是不再 1:1),经 `onLayerError` 上报。
 */
export async function mountInvisibleLayer(options: InvisibleLayerOptions): Promise<InvisibleLayer> {
  if (!blendSupported()) throw new InvisibleLayerFailure("unsupported", new Error("mix-blend-mode unsupported"));
  let image = renderImage(options);
  let host = createHost(image, options.scheme);
  const stopRatio = watchPixelRatio(() => {
    try {
      image = renderImage(options);
      applyImage(host, image);
    } catch (cause) {
      // 保留旧砖,上报
      options.onLayerError?.(cause instanceof InvisibleLayerFailure ? cause : new InvisibleLayerFailure("render", cause));
    }
  });
  const stopWatchdog = startLayerWatchdog({
    inspect: () => layerTamper(host, options.scheme),
    restore: () => {
      host.remove();
      host = createHost(image, options.scheme);
    },
    targets: () => invisibleTargets(host),
    relevant: (record) => record.target !== document.body || removedNode(record, host),
    onTamper: options.onTamper,
    fallbackMs: LAYER_WATCHDOG_FALLBACK_MS,
  });
  return {
    destroy() {
      stopWatchdog();
      stopRatio();
      host.remove();
    },
  };
}
