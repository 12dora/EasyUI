"use client";

/**
 * `PlateInput` 在窄格子里(发货单表头 7.5rem 列、表格格子 sm、`FieldStack` 半高)放不下「牵引车 + 挂车」时:
 * - 显示(未聚焦、只读、禁用):牵引车照全写,挂车收成「+挂」/「+超」;完整车牌进原生 `title` 与读屏名。单块车牌从不改。
 * - 编辑(聚焦或省份面板开着):控件盒浮成一层(`position: fixed`,表格格子的 `overflow: hidden` 裁不到),锚在原位、同高,
 *   宽 = 文字实测 + 省份格 / 编辑态尾部(尾字格、「+挂车」或挂车一段)/ 边框 / 内边距,不出视口(右边放不下往左挪);原位留一个同宽同高的占位,表单 / 表格排版不动。
 *   滚动 / 改窗口大小时跟着占位重定位;fixed 的包含块不是视口(transform、`container-type` 等)时按实测纠偏。
 * 拆挂车只调 `./plate` 的 `splitTrailer`(规则不在这里);排版实测在 plate-input-measure.ts。
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { splitTrailer } from "../plate/plate";
import { affixChrome, boxOf, inputContentWidth, inputTextWidth, viewportSpan, type PlateBox } from "./plate-input-measure";

/** 浮起时离视口边缘留的距离(px)。 */
const EDGE = 4;
/** 光标位(px):文字刚好放满时光标不被挤出。 */
const CARET = 2;
/** 浮层的层级:压过同页内容与表格固定列 / 吸顶表头,低于锚定浮层(省份面板、候选,1050)与对话框(1000)。 */
const FLOAT_Z = 900;
/**
 * 只读挂车段(含 antd `.ant-input-suffix` 的 4px 左外边距)的固定装饰宽(px):
 * suffix margin-inline-start(4) + `TAIL_CLASS` 左边框(1) + ps-1(4) + 2×gap-0.5(4) + 省份格右边框(1) + pe-1(4) = 18。
 * 挂车段从未挂载实测时,用「挂车文字宽 + 此常量」估算段宽。
 */
const TRAILER_SEGMENT_CHROME = 18;

/** 浮起后的盒:宽与向左挪的距离(px)。 */
export interface PlateFloatBox {
  width: number;
  shift: number;
}

/** 显示用的收起写法(牵引车去掉省份格里的省份 + 「+挂」);不是合格的牵引车 + 挂车为 null。 */
export function compactPlateText(full: string, province: string): string | null {
  const { tractor, kind } = splitTrailer(full);
  if (!kind) return null;
  const head = province && tractor.startsWith(province) ? tractor.slice(province.length) : tractor;
  return `${head}+${kind}`;
}

/**
 * 浮起的盒(纯函数):`need` 放得下就不浮起(null);否则宽取 `need`,不超过可见范围(两边各留 `EDGE`),
 * 右边越界就往左挪(不越过可见范围左边)。可见范围比原盒还窄时不浮起。
 */
export function plateFloatBox(base: { left: number; width: number }, need: number, span: { left: number; right: number }): PlateFloatBox | null {
  if (!(base.width > 0) || need <= base.width + 0.5) return null;
  const room = span.right - span.left - 2 * EDGE;
  const width = Math.min(need, room);
  if (width <= base.width + 0.5) return null;
  const overflow = base.left + width - (span.right - EDGE);
  const shift = Math.max(0, Math.min(overflow, base.left - (span.left + EDGE)));
  return { width, shift };
}

/** 浮层:视口坐标的左上与宽(高 = 原盒高)。 */
interface Floating {
  left: number;
  top: number;
  width: number;
  anchor: PlateBox;
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
const sameFloat = (a: Floating | null, b: Floating | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    near(a.left, b.left) &&
    near(a.top, b.top) &&
    near(a.width, b.width) &&
    near(a.anchor.width, b.anchor.width) &&
    near(a.anchor.height, b.anchor.height) &&
    a.anchor.display === b.anchor.display &&
    a.anchor.verticalAlign === b.anchor.verticalAlign);

/** 根节点尺寸变化、以及编辑中滚动 / 改窗口大小的计数(变了重量)。 */
function useLayoutTick(root: RefObject<HTMLElement | null>, editing: boolean): number {
  const [tick, setTick] = useState(0);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setTick((value) => value + 1));
    observer.observe(node);
    return () => observer.disconnect();
  }, [root]);
  useEffect(() => {
    if (!editing) return;
    const bump = () => setTick((value) => value + 1);
    window.addEventListener("scroll", bump, { capture: true, passive: true });
    window.addEventListener("resize", bump);
    return () => {
      window.removeEventListener("scroll", bump, { capture: true });
      window.removeEventListener("resize", bump);
    };
  }, [editing]);
  return tick;
}

/** 读屏名:宿主的 `aria-label`,没有则取关联 `<label>` 的文字。 */
function nameOf(input: HTMLInputElement, own: string | undefined): string {
  if (own) return own;
  return [...(input.labels ?? [])]
    .map((label) => label.textContent?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

/** 占位:原位同宽同高(行内控件用 inline-block,纵向对齐照抄),读屏不读。 */
function placeholderStyle(anchor: PlateBox): CSSProperties {
  const inline = anchor.display.startsWith("inline");
  return { display: inline ? "inline-block" : "block", width: anchor.width, height: anchor.height, verticalAlign: inline ? anchor.verticalAlign : undefined, flex: "none" };
}

function floatStyle(float: Floating, correction: { x: number; y: number }): CSSProperties {
  return {
    position: "fixed",
    left: float.left + correction.x,
    top: float.top + correction.y,
    width: float.width,
    height: float.anchor.height,
    maxWidth: "none",
    margin: 0,
    zIndex: FLOAT_Z,
    // antd 输入框带 `transition: all`:位置不能过渡(滚动时跟手;过渡中实测位置会滞后,纠偏会来回追)。
    transition: "none",
  };
}

interface TrailerWidthCache {
  trailer: string;
  width: number;
}

/** 非编辑态挂车只读段占的宽(未挂载或无排版为 0)。 */
function trailerSuffixWidth(node: HTMLElement): number {
  const trailer = node.querySelector<HTMLElement>("[data-part='plate-trailer']");
  if (!trailer) return 0;
  const box = trailer.closest<HTMLElement>(".ant-input-suffix") ?? trailer;
  const width = box.getBoundingClientRect().width;
  if (!(width > 0)) return 0;
  const style = getComputedStyle(box);
  const ml = Number.parseFloat(style.marginLeft) || 0;
  const mr = Number.parseFloat(style.marginRight) || 0;
  return width + ml + mr;
}

/**
 * 显示态:按「展示只读挂车段时,牵引车文字能否放进输入框内容盒」决定是否收起。
 * 挂车段已挂载且有实测宽时缓存该宽并用于两态,使收起 / 展开间不来回抖动;从未实测时以「挂车文字宽 + TRAILER_SEGMENT_CHROME」估算。
 */
/** 显示态的牵引车(省份后的部分)与挂车原文,两种分隔写法拆出来相同。 */
interface PlatePair {
  tractorRest: string;
  trailer: string;
}

function measureCompact(node: HTMLElement, el: HTMLInputElement, candidate: string | null, pair: PlatePair, cache: { current: TrailerWidthCache | null }): string | null {
  if (candidate === null) return null;
  const { tractorRest, trailer } = pair;
  const mounted = trailerSuffixWidth(node);
  if (mounted > 0) cache.current = { trailer, width: mounted };
  const segmentWidth = mounted > 0 ? mounted : cache.current?.trailer === trailer ? cache.current.width : inputTextWidth(el, trailer) + TRAILER_SEGMENT_CHROME;
  const available = inputContentWidth(el) + mounted;
  return available > 0 && inputTextWidth(el, tractorRest) + segmentWidth > available + 0.5 ? candidate : null;
}

/** 编辑态:原位(浮起中按占位量,`previous`)放不下文字才浮起;`chrome` = 控件盒里输入框内容盒以外的宽(`affixChrome`)。 */
function measureFloat(node: HTMLElement, el: HTMLInputElement, previous: { holder: HTMLElement; float: Floating } | null, chrome: number, rest: string): Floating | null {
  const anchor = previous ? { ...boxOf(previous.holder), display: previous.float.anchor.display, verticalAlign: previous.float.anchor.verticalAlign } : boxOf(node);
  const text = inputTextWidth(el, rest);
  // 文字放得进原盒就不浮起(光标位只在浮起时加)。
  if (text <= anchor.width - chrome + 0.5) return null;
  const fitted = plateFloatBox(anchor, text + chrome + CARET, viewportSpan());
  return fitted ? { left: anchor.left - fitted.shift, top: anchor.top, width: fitted.width, anchor } : null;
}

/**
 * fixed 的包含块不是视口(祖先带 transform / filter / contain,或 `container-type` —— 库的工作区容器就是,且随页面滚动):
 * 实测位置 − 写进样式的位置 = 包含块偏移(与本节点无关),每次重量都按它反向纠正。量不到排版(盒宽 0)时不纠。
 */
function measureCorrection(node: HTMLElement, float: Floating, correction: { x: number; y: number }): { x: number; y: number } | null {
  const actual = boxOf(node);
  if (!(actual.width > 0)) return null;
  return { x: -(actual.left - (float.left + correction.x)), y: -(actual.top - (float.top + correction.y)) };
}

const sameCorrection = (a: { x: number; y: number }, b: { x: number; y: number }) => near(a.x, b.x) && near(a.y, b.y);

/** 本次要换的纠偏(不用换为 null);`tries` 记每个浮层位置纠过几次,至多 2 次。 */
function nextCorrection(node: HTMLElement, float: Floating, correction: { x: number; y: number }, tries: { float: Floating | null; count: number }): { x: number; y: number } | null {
  if (tries.float !== float) {
    tries.float = float;
    tries.count = 0;
  }
  const fixed = tries.count < 2 ? measureCorrection(node, float, correction) : null;
  if (!fixed || sameCorrection(correction, fixed)) return null;
  tries.count += 1;
  return fixed;
}

const ZERO = { x: 0, y: 0 };

export interface PlateFitOptions {
  root: RefObject<HTMLElement | null>;
  input: RefObject<HTMLInputElement | null>;
  /** 规范写法的整串(省份 + 其余)。 */
  full: string;
  province: string;
  /** 输入框里编辑中的文字(省份格之外)。 */
  rest: string;
  /** 编辑中(聚焦或省份面板开着,且可编辑):浮起;否则显示。 */
  editing: boolean;
  /** 控件根节点的类名(浮起时追加 `easy-plate-input-floating`)。 */
  rootClassName: string | undefined;
  /** 编辑态尾部的排版键(尾部内容变了重量;根盒宽不变时 ResizeObserver 不报)。 */
  layout?: string;
  "aria-label"?: string;
}

/** 展开到 antd `Input` 上的部分。 */
export interface PlateFitInputProps {
  value: string;
  title: string | undefined;
  "aria-label": string | undefined;
  "data-plate-display": "compact" | undefined;
  style: CSSProperties | undefined;
  rootClassName: string | undefined;
}

export interface PlateFit {
  /** 输入框的值 / title / 读屏名 / 浮起样式与根类。 */
  input: PlateFitInputProps;
  /** 浮起时原位占位的样式(渲染在控件根节点之后的同级);不浮起为 undefined。 */
  placeholder: CSSProperties | undefined;
  /** 占位节点的 ref(浮起时按它重定位)。 */
  placeholderRef: RefObject<HTMLSpanElement | null>;
}

function fitInputProps(options: PlateFitOptions, shownCompact: string | null, shownName: string | undefined, style: CSSProperties | undefined): PlateFitInputProps {
  return {
    value: shownCompact ?? options.rest,
    title: shownCompact ? options.full : undefined,
    "aria-label": shownName ?? options["aria-label"],
    "data-plate-display": shownCompact ? "compact" : undefined,
    style,
    rootClassName: style ? `${options.rootClassName ?? ""} easy-plate-input-floating`.trim() : options.rootClassName,
  };
}

/** 量放不放得下:显示时决定收不收起,编辑时决定浮起多宽。 */
export function usePlateFit(options: PlateFitOptions): PlateFit {
  const { root, input, full, province, rest, editing, layout } = options;
  const own = options["aria-label"];
  const tick = useLayoutTick(root, editing);
  const placeholderRef = useRef<HTMLSpanElement | null>(null);
  const [float, setFloat] = useState<Floating | null>(null);
  const [correction, setCorrection] = useState(ZERO);
  /** 每个浮层位置至多纠偏 2 次(包含块偏移是常量,一次即对;宿主样式让位置不跟样式走时也不会来回追)。 */
  const tries = useRef<{ float: Floating | null; count: number }>({ float: null, count: 0 });
  const trailerWidth = useRef<TrailerWidthCache | null>(null);
  const [compact, setCompact] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | undefined>(undefined);
  const floating = editing && float !== null;
  const { tractor, trailer, kind } = splitTrailer(full);
  const tractorRest = province && tractor.startsWith(province) ? tractor.slice(province.length) : tractor;
  const candidate = kind ? `${tractorRest}+${kind}` : null;

  useLayoutEffect(() => {
    const node = root.current;
    const el = input.current;
    if (!node || !el) return;
    if (!editing) {
      setFloat(null);
      setCorrection(ZERO);
      const nextCompact = measureCompact(node, el, candidate, { tractorRest, trailer }, trailerWidth);
      setCompact((current) => (current === nextCompact ? current : nextCompact));
      const nextName = candidate !== null ? [nameOf(el, own), full].filter(Boolean).join(" ") : undefined;
      setDisplayName((current) => (current === nextName ? current : nextName));
      return;
    }
    setCompact(null);
    setDisplayName(undefined);
    const holder = floating ? placeholderRef.current : null;
    const next = measureFloat(node, el, holder && float ? { holder, float } : null, affixChrome(node, el), rest);
    setFloat((current) => (sameFloat(current, next) ? current : next));
    if (!floating) return;
    const fixed = nextCorrection(node, float, correction, tries.current);
    if (fixed) setCorrection(fixed);
  }, [root, input, editing, floating, float, correction, rest, full, tractorRest, trailer, candidate, own, tick, layout]);

  const style = floating ? floatStyle(float, correction) : undefined;
  return {
    input: fitInputProps(options, editing ? null : compact, editing || candidate === null ? undefined : displayName, style),
    placeholder: floating ? placeholderStyle(float.anchor) : undefined,
    placeholderRef,
  };
}
