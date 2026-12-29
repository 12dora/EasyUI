"use client";

import { useCallback, useContext, useEffect, useMemo, type Ref } from "react";

import type { CardOverflow, CardProps } from "./card-root";
import { CARD_CLICKABLE_ROOT, CardClickProvider, cardClickKind, useCardClickTarget } from "./card-click";
import { CardCollapseContext, CardCollapseFrameContext, CardContext, PENDING_PADDING_X, SIZE_SPEC, type CardCollapseFrame, type CardContextValue, type CardPhoneSurface, type CardSize, type CardSizeSpec } from "./card-context";
import { useCompactLayoutState } from "./use-compact-layout";

/**
 * 卡片外壳(`Card` 不可折叠时的全部渲染;可折叠卡片的按需分包 `card-collapsible.tsx` 也直接渲染它):
 * 表面 / 内边距 / 槽间距、整卡点击、尺寸上下文、可折叠接线(`CardCollapseFrameContext`)。
 * 单独成模块:按需分包只引外壳,不引 `card.tsx`(否则打包器把整个 card 入口的代码拉进与分包共享的 chunk)。契约见 `card.tsx`。
 */

const SURFACE =
  "relative flex h-full min-w-0 flex-col OVERFLOW rounded-[var(--radius-surface,0.5rem)] border border-hairline bg-paper shadow-card";

// 紧凑版式下的 plain:不放任何卡片外观类(宽时直接用 SURFACE,由 JS 判定)。
const PLAIN_SURFACE = "relative flex h-full min-w-0 flex-col OVERFLOW";

// 紧凑与否还不知道(服务端 / 水合那一帧):沿用 0.7.0 的 ws-md 容器查询,首屏与服务端输出一致、不闪。
const PENDING_SURFACE =
  "relative flex h-full min-w-0 flex-col OVERFLOW ws-md:rounded-[var(--radius-surface,0.5rem)] ws-md:border ws-md:border-hairline ws-md:bg-paper ws-md:shadow-card";


/** 生效的表面;`pending` = plain 且紧凑与否未知,交给容器查询。 */
type SurfaceState = CardPhoneSurface | "pending";

const OVERFLOW_CLASS: Record<CardOverflow, string> = {
  clip: "overflow-clip [overflow-clip-margin:4px]",
  hidden: "overflow-hidden",
  visible: "overflow-visible",
};

const SURFACE_CLASS: Record<SurfaceState, string> = { card: SURFACE, plain: PLAIN_SURFACE, pending: PENDING_SURFACE };

function surfaceClass(overflow: CardOverflow, surface: SurfaceState): string {
  return SURFACE_CLASS[surface].replace("OVERFLOW", OVERFLOW_CLASS[overflow]);
}

// plain(紧凑)只留上下内边距;pending 从 ws-md 起补回水平内边距。
function paddingClass(spec: CardSizeSpec, size: CardSize, flush: boolean, surface: SurfaceState): string {
  if (flush || surface === "plain") return spec.paddingY;
  return surface === "pending" ? `${spec.paddingY} ${PENDING_PADDING_X[size]}` : spec.padding;
}

/** `surface` 是生效的表面(见 `useEffectiveSurface`),不是 props 原值。 */
// 可折叠卡片的占位(分包到达前)收起态:先用 CSS 藏起标题带之后的内容,首帧就是收起的版面。
const COLLAPSED_PLACEHOLDER = "[&>[data-part=card-header]~*]:hidden";

function collapseFrameClass(frame: CardCollapseFrame | null, gap: string): string {
  if (!frame) return gap;
  if (frame.panel) return "";
  return frame.value.open ? gap : `${gap} ${COLLAPSED_PLACEHOLDER}`;
}

function cardClass({ size = "md", flush = false, interactive = false, overflow = "clip", className = "" }: CardProps, surface: SurfaceState, clickable: boolean, frame: CardCollapseFrame | null): string {
  const spec = SIZE_SPEC[size];
  return [
    surfaceClass(overflow, surface),
    collapseFrameClass(frame, spec.gap),
    paddingClass(spec, size, flush, surface),
    interactive ? "easy-lift" : "",
    clickable ? CARD_CLICKABLE_ROOT : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

/** 生效的表面:只有 `plain` 且处于紧凑版式时才去外观;紧凑与否未知时为 `pending`。 */
function useEffectiveSurface(phoneSurface: CardPhoneSurface): SurfaceState {
  const compact = useCompactLayoutState();
  if (phoneSurface !== "plain" || compact === false) return "card";
  return compact === null ? "pending" : "plain";
}

function cardCollapseDataAttrs(props: CardProps, frame: CardCollapseFrame | null) {
  if (!frame) return { "data-clickable": cardClickKind(props) };
  return { "data-collapsible": true as const, "data-open": String(frame.value.open) };
}

function cardDataAttrs(props: CardProps, surface: SurfaceState, frame: CardCollapseFrame | null) {
  const { size = "md", flush = false, tone = "default", interactive = false, overflow = "clip", phoneSurface = "card", testId } = props;
  return {
    "data-part": "card",
    "data-size": size,
    "data-tone": tone,
    "data-flush": flush || undefined,
    "data-interactive": interactive || undefined,
    ...cardCollapseDataAttrs(props, frame),
    "data-overflow": overflow,
    "data-phone-surface": phoneSurface,
    "data-surface": surface === "pending" ? undefined : surface,
    "data-test-id": testId,
  };
}

/**
 * 根元素是 div / section / article 的联合,对象 ref 不能直接按 HTMLElement 交给 div;
 * 包一层回调 ref,把节点写回宿主的 ref(回调 ref 的清理函数原样返回)。
 */
function useElementRef(ref: Ref<HTMLElement> | undefined) {
  return useCallback(
    (node: HTMLElement | null) => {
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
      return undefined;
    },
    [ref],
  );
}

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量;本仓库不带 Node 类型,只声明用到的那一点。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 开发环境:Card 套 Card 报一次(每个嵌套实例挂载时),生产不检查。 */
function useWarnNestedCard(): void {
  const { inCard } = useContext(CardContext);
  useEffect(() => {
    if (inCard && process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console -- 开发期接线提示
      console.error("[EasyUI] <Card> 嵌套在另一个 <Card> 里:双层圆角与双发丝线。分组用 Section / BlockHeader,并列用 CardGrid。");
    }
  }, [inCard]);
}

/** 卡片版式上下文(尺寸 / 贴边 / 生效表面)。 */
function useCardLayoutValue(size: CardSize, flush: boolean, surface: SurfaceState): CardContextValue {
  const phone = surface === "card" ? "card" : "plain";
  const pending = surface === "pending";
  return useMemo(() => ({ size, flush, phoneSurface: phone, inCard: true, pending, insetFromWide: false }), [size, flush, phone, pending]);
}

export function CardFrame(props: CardProps) {
  const { as: Tag = "div", size = "md", flush = false, tone = "default", phoneSurface = "card", children } = props;
  useWarnNestedCard();
  const surface = useEffectiveSurface(phoneSurface);
  const ref = useElementRef(props.ref);
  // 可折叠卡片的接线只给这一层:子孙卡片(误用的卡套卡)读不到。
  const frame = useContext(CardCollapseFrameContext);
  const target = useCardClickTarget(props);
  const click = frame ? null : target;
  const layout = useCardLayoutValue(size, flush, surface);
  return (
    <CardContext.Provider value={layout}>
      <CardCollapseFrameContext.Provider value={null}>
        <CardCollapseContext.Provider value={frame?.value ?? null}>
          <CardClickProvider value={click}>
            <Tag
              ref={ref}
              id={props.id}
              style={props.style}
              aria-label={props["aria-label"]}
              aria-labelledby={props["aria-labelledby"]}
              aria-describedby={props["aria-describedby"]}
              className={cardClass(props, surface, click !== null, frame)}
              {...cardDataAttrs(props, surface, frame)}
            >
              {tone === "attention" ? (
                <span className="absolute inset-y-0 left-0 w-0.75 rounded-l-[inherit] bg-[rgb(var(--status-pending))]" aria-hidden="true" data-part="tone-bar" />
              ) : null}
              {children}
            </Tag>
          </CardClickProvider>
        </CardCollapseContext.Provider>
      </CardCollapseFrameContext.Provider>
    </CardContext.Provider>
  );
}
