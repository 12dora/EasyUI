"use client";

/**
 * 水印 `EasyWatermark`(入口 `@easy-enterprise/ui/watermark/react`,明水印打开时按需加载 antd):包住应用外壳或打印纸面内容,
 * 覆盖层铺满这层包裹(`relative`)。
 *
 * - 明水印(`settings.visibleEnabled`):antd `Watermark` 适配(明水印打开时才按需加载,见 `visible-mark-loader.ts`),颜色取主题 `--ink` 令牌,透明度 / 字号 / 间距取设置
 *   (`visibleOpacity` 深色 ×0.8 / `visibleFontSize` / `visibleGap`),旋转 -22°、字体 `--font-sans`;覆盖层带 `easy-watermark-visible` 类
 *   (watermark.css 给它 `print-color-adjust: exact`,打印时照印)。画好之前覆盖层 `aria-busy`,放在打印纸面里时自动打印 / 「打印」会等它落定。
 *   覆盖层带 `data-print-required`:重试期间打印一直等(不受常规 10 秒兜底约束),到必需上限仍没画好才不放行。antd 部分分包取不到时挂着期间自动退避重试;用尽后
 *   覆盖层带 `data-print-blocked`(自动打印与「打印」直接拦下,见 `print-ready.ts`)、经 `onLayerError` 报
 *   `{ code: "load", layer: "visible" }`,并在包裹层右下角给出「重试」;重试后画好,被拦下的自动打印接着打印。
 * - 隐水印(`settings.invisibleEnabled` 且 `session.payloadDigits` 非空):按需加载编码器,挂一层固定铺满视口的编码底纹
 *   (按设备像素渲染,随深浅色 / DPR 重画)与看门狗,见 `invisible-layers.ts`;打印不印。打印纸面里不要开(给 `invisible={false}`)。
 *   挂不上(分包取不到 / 浏览器不支持 / 绘制失败)经 `onLayerError` 报出,与篡改无关。
 * - 明水印覆盖层同样有看门狗(`visible-watchdog.ts`,DOM 变动触发):被移出 / 隐藏即放回并经同一个 `onTamper` 报 `removed` / `hidden`。
 * - 内容里需要「只显示自己水印」的区域(设置卡片预览框)经 `useWatermarkExclusion` 登记,明水印覆盖层在该区域让位(见 `watermark-exclusion.tsx`)。
 * - 文字行见 `watermarkLines`;日期时间按服务端时间、每整分更新,整分后调 `onNeedSession` 让宿主重取载荷;
 *   水印由关转开、或隐水印打开时手里没有载荷数字,也立即调一次(每个边沿一次)。
 * - 静态覆盖层,不做任何动画,与 MotionPolicy 无关。两项都关时只渲染包裹层与子节点、不加载任何水印代码。
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import { useDefaultLabels } from "../use-default-labels";
import { watermarkLines } from "./content";
import "./watermark.css";
import type { CodecStyle } from "./codec";
import type { WatermarkBinding, WatermarkLayerError } from "./types";
import { useInvisibleWatermark } from "./use-invisible-watermark";
import { useWatermarkClock } from "./use-watermark-clock";
import { VisibleMarkFailure } from "./visible-mark-failure";
import { useVisibleMark } from "./visible-mark-loader";
import { useVisibleLayerWatchdog } from "./visible-watchdog";
import { useExclusionRegistry, WatermarkExclusionProvider } from "./watermark-exclusion";
import { EASY_WATERMARK_LABEL_CATALOG, type EasyWatermarkLabels } from "./watermark-labels";
import { useWatermarkStyle, watermarkStyleKey, type WatermarkScheme, type WatermarkVisualStyle } from "./watermark-style";

export interface EasyWatermarkProps extends Omit<WatermarkBinding, "session"> {
  /** 会话载荷;不给 / `null` 时不挂隐水印,日期时间按本机时钟。 */
  session?: WatermarkBinding["session"];
  /** 是否挂隐水印(仍需 `settings.invisibleEnabled`);打印纸面里给 `false`。缺省 true。 */
  invisible?: boolean;
  /** 被覆盖的内容(应用外壳 / 打印纸面内容)。 */
  children: ReactNode;
  /** 包裹层的额外类(如 `h-full`)。 */
  className?: string;
  /**
   * 明水印配色:缺省 `auto` 随主题,打印(Ctrl+P)时自动转浅色一档重画;放在打印纸面(`.eui-print-doc` 内)时自动为 `light`。
   * 也可显式给 `light`(纸面恒为白底)。
   */
  scheme?: WatermarkScheme;
  /**
   * 隐水印编码参数覆盖(单元边长 / 幅度 / 载波周期 band,在 `DEFAULT_CODEC_STYLE` 上合并):只给调参工具用(如陈列站水印实验室),
   * 生产不传——还原工具按缺省参数解码。
   */
  codecStyle?: CodecStyle;
  /** 包裹层 `data-test-id`;明水印覆盖层为 `${testId}-visible`,加载失败提示为 `${testId}-visible-failed`。 */
  testId?: string;
  labels?: Partial<EasyWatermarkLabels>;
  locale?: string;
}

function splitWatermarkText(text: string): string[] {
  return text === "" ? [] : text.split("\n");
}

function visibleLayerTestId(testId: string | undefined): string | undefined {
  return testId ? `${testId}-visible` : undefined;
}

function sessionDigits(session: WatermarkBinding["session"]): string | null {
  return session?.payloadDigits ?? null;
}

/** 包裹层是否在打印纸面里(挂上后、绘制前查一次祖先:配色在第一次画之前就定下)。 */
function useInPrintSheet(): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inSheet, setInSheet] = useState(false);
  useLayoutEffect(() => {
    setInSheet(Boolean(ref.current?.closest(".eui-print-doc, .eui-print-sheet")));
  }, []);
  return [ref, inSheet];
}

type ModelProps = Omit<EasyWatermarkProps, "children" | "className" | "testId" | "scheme"> & { scheme: WatermarkScheme };

function useEasyWatermarkModel(props: ModelProps) {
  const { settings, identity, session = null, onNeedSession, onTamper, onLayerError, invisible = true, scheme, codecStyle } = props;
  const invisibleOn = Boolean(invisible && settings.invisibleEnabled);
  const active = Boolean(settings.visibleEnabled || invisibleOn);
  const digits = sessionDigits(session);
  const now = useWatermarkClock(session?.serverTime, active, onNeedSession, invisibleOn && digits === null);
  // 按文字内容记忆:宿主每次渲染给新的 settings / identity 对象也不触发重画
  const text = watermarkLines(settings, identity, now).join("\n");
  const lines = useMemo(() => splitWatermarkText(text), [text]);
  const style = useWatermarkStyle(settings, scheme);
  useInvisibleWatermark({ enabled: invisibleOn, digits, scheme: style?.screenScheme ?? null, codecStyle, onTamper, onLayerError });
  return { lines, style, showVisible: settings.visibleEnabled };
}

interface VisibleLayerProps {
  lines: readonly string[];
  style: WatermarkVisualStyle | null;
  testId?: string;
  layerRef: RefObject<HTMLDivElement | null>;
  labels: EasyWatermarkLabels;
  onLayerError?: (error: WatermarkLayerError) => void;
}

/**
 * 明水印覆盖层:未画好时 `aria-busy`(整层 `aria-hidden`);文字或样式(配色 / 深浅 / 字号 / 间距)变了都重新等画好。
 * antd 部分分包取不到(自动重试用尽)时保持 `aria-busy` 并标 `data-print-blocked`:打印被拦下,不出没有水印的纸;
 * 覆盖层与看门狗照常,旁边给「重试」。
 */
function VisibleLayer({ lines, style, testId, layerRef, labels, onLayerError }: VisibleLayerProps) {
  const [drawnKey, setDrawnKey] = useState<string | null>(null);
  const errorRef = useRef(onLayerError);
  useEffect(() => {
    errorRef.current = onLayerError;
  }, [onLayerError]);
  const onFailed = useCallback((cause: unknown) => errorRef.current?.({ code: "load", layer: "visible", cause }), []);
  const { component: Mark, failed, retry } = useVisibleMark(onFailed);
  const key = `${lines.join("\n")}#${watermarkStyleKey(style)}`;
  const onDrawn = useCallback(() => setDrawnKey(key), [key]);
  const settled = !failed && drawnKey === key;
  return (
    <>
      <div
        ref={layerRef}
        className="easy-watermark-visible"
        aria-hidden="true"
        aria-busy={settled ? undefined : true}
        data-print-required="true"
        data-print-blocked={failed ? "watermark" : undefined}
        data-test-id={testId}
      >
        {style && Mark ? <Mark lines={lines} style={style} onDrawn={onDrawn} /> : null}
      </div>
      {failed ? <VisibleMarkFailure labels={labels} onRetry={retry} testId={testId ? `${testId}-failed` : undefined} /> : null}
    </>
  );
}

export function EasyWatermark({ children, className = "", testId, scheme = "auto", labels, locale, ...rest }: EasyWatermarkProps) {
  const [wrapperRef, inSheet] = useInPrintSheet();
  const text = useDefaultLabels(EASY_WATERMARK_LABEL_CATALOG, labels, locale);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const { lines, style, showVisible } = useEasyWatermarkModel({ ...rest, scheme: inSheet ? "light" : scheme });
  const exclusions = useExclusionRegistry(wrapperRef, layerRef, showVisible);
  useVisibleLayerWatchdog({ layerRef, wrapperRef, active: showVisible, onTamper: rest.onTamper });
  return (
    <WatermarkExclusionProvider value={exclusions}>
      <div ref={wrapperRef} className={`relative ${className}`} data-test-id={testId}>
        {children}
        {showVisible ? <VisibleLayer lines={lines} style={style} testId={visibleLayerTestId(testId)} layerRef={layerRef} labels={text} onLayerError={rest.onLayerError} /> : null}
      </div>
    </WatermarkExclusionProvider>
  );
}
