"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { SECTION_OFFSET_PX } from "./scroll-spy-dom";
import { SECTION_NAV_LABEL_CATALOG, type SectionNavLabels } from "./section-nav-labels";
import { inSplitSide, revealActivePill, writeNavTop, writeTail } from "./section-nav-dom";
import { useSplitSideStacked } from "./split-pane-side-scope";
import { useCompactLayout } from "./use-compact-layout";
import { useScrollSpy, type ScrollSpyMetrics } from "./use-scroll-spy";

export type { SectionNavLabels } from "./section-nav-labels";
export { SECTION_NAV_LABEL_CATALOG } from "./section-nav-labels";

export interface SectionNavItem {
  /** 目标分区的 DOM id。 */
  id: string;
  label: ReactNode;
  /** 拼 `${testId}-<key>` 用的短名,缺省用 `id`。 */
  key?: string;
}

/**
 * `auto`(缺省):放在 `SplitPane` 侧栏里时跟分栏走 —— 单列堆叠为胶囊条、并排为目录(与 `stackBelow` 同一断点);
 * 单独放时紧凑版式(`useCompactLayout`)为胶囊条,否则为粘性目录。
 */
export type SectionNavLayout = "auto" | "rail" | "pills";

export interface SectionNavProps {
  items: readonly SectionNavItem[];
  layout?: SectionNavLayout;
  /** 吸顶页眉的选择器:判定线、落点与粘性目录的 `top` 都让开它。缺省 `PageHeader sticky`;`null` = 不让开。 */
  header?: string | null;
  /** 当前分区变化(滚动跟随与点击都会回调)。 */
  onActiveChange?: (id: string) => void;
  labels?: Partial<SectionNavLabels>;
  locale?: UiLocale;
  /** 导航名:读屏名与目录标题同一来源,缺省 `labels.title`(「本页目录」/ "On this page")。 */
  "aria-label"?: string;
  /** 点击后平滑滚动的动效;`MotionPolicy` 关掉或系统减少动态效果时直接跳。 */
  motion?: MotionProp;
  testId?: string;
}

const ITEM_FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";
const RAIL_ITEM = `block rounded-[var(--radius-control)] px-2 py-1.5 text-body transition-colors ${ITEM_FOCUS}`;
const PILL_ITEM = `block shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-body transition-colors ${ITEM_FOCUS}`;
const ITEM_STATE = {
  rail: { active: "bg-ink/[0.06] font-medium text-ink", idle: "text-ink-soft hover:bg-ink/[0.04] hover:text-ink" },
  pills: { active: "border-ink/20 bg-ink/[0.06] font-medium text-ink", idle: "border-hairline text-ink-soft hover:text-ink" },
} as const;
const RAIL_NAV = "flex min-w-0 flex-col gap-1";
/** 单独放时目录自己吸顶;放在 `SplitPane` 侧栏里时由侧栏吸顶,不再叠一层(侧栏里目录下方另有内容时会错位压住)。 */
const RAIL_STICKY = "sticky top-[var(--easy-section-nav-top,0px)]";
const PILLS_NAV = "relative min-w-0";

/**
 * 页内目录:长设置页 / 长详情页的分节跳转 + 滚动高亮。
 *
 * 宽版是粘性目录(`top` 现量吸顶页眉,写成 `--easy-section-nav-top`;放在 `SplitPane mode="document"` 侧栏里时
 * 变量写在分栏根上,侧栏传 `sideStickyTop="var(--easy-section-nav-top, 0px)"`),紧凑版式是正文上方一条横向滚动的
 * 胶囊条;放在 `SplitPane` 侧栏里时形态跟分栏是否堆叠走(见 `SectionNavLayout`)。标题与读屏名同一来源
 * (`aria-label` ?? `labels.title`)。当前项规则与跳转见 `useScrollSpy`;当前项带 `aria-current="location"`。
 * 分区列末尾放 `<SectionNav.Tail />`:补足空白,短的末个分区也能滚到判定线上。
 * `items` 请保持稳定引用(组件 `memo`,宿主表单每次键入重渲染时不跟着重量)。
 * 晚出现 / 重挂的分区在第一次滚动、尺寸变化或点击时收进来(宿主重渲染不会);`items` 只列会渲染的分区。
 */
function SectionNavImpl({ items, layout = "auto", header, onActiveChange, labels, locale, "aria-label": ariaLabel, motion, testId }: SectionNavProps) {
  const copy = useDefaultLabels(SECTION_NAV_LABEL_CATALOG, labels, locale);
  // 一个来源:目录标题(看得见、aria-hidden)就是导航的读屏名,两边不会说两样话。
  const title = ariaLabel ?? copy.title;
  const shape = useNavShape(layout);
  const navRef = useRef<HTMLElement | null>(null);
  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const spy = useScrollSpy({ ids, header, onActiveChange, motion });
  const current = spy.active ?? ids[0] ?? null;
  useNavVariables(navRef, ids, spy.metrics);
  const inSide = useInSplitSide(navRef);
  useLayoutEffect(() => {
    if (shape === "pills") revealActivePill(navRef.current, current);
  }, [shape, current]);
  const rail = shape === "rail";
  return (
    <nav
      ref={navRef}
      aria-label={title}
      data-part="section-nav"
      data-layout={shape}
      data-test-id={testId}
      className={rail ? (inSide ? RAIL_NAV : `${RAIL_STICKY} ${RAIL_NAV}`) : PILLS_NAV}
    >
      {rail ? (
        <p aria-hidden="true" className="px-2 text-caption text-ink-faint" data-part="section-nav-title">
          {title}
        </p>
      ) : null}
      <ul className={rail ? "flex flex-col gap-0.5" : "flex gap-2 overflow-x-auto"} data-part="section-nav-list">
        {items.map((item) => (
          <SectionNavLink key={item.id} item={item} shape={shape} active={item.id === current} testId={testId} onJump={spy.jumpTo} />
        ))}
      </ul>
    </nav>
  );
}

function useInSplitSide(navRef: RefObject<HTMLElement | null>): boolean {
  const [inSide, setInSide] = useState(false);
  useLayoutEffect(() => {
    setInSide(navRef.current ? inSplitSide(navRef.current) : false);
  }, [navRef]);
  return inSide;
}

function useNavShape(layout: SectionNavLayout): "rail" | "pills" {
  const compact = useCompactLayout();
  const splitStacked = useSplitSideStacked();
  if (layout !== "auto") return layout;
  // 在 SplitPane 侧栏里只看分栏是否堆叠:ws-md 到 ws-lg 之间(缺省 stackBelow)侧栏已单列,也要胶囊条。
  if (splitStacked !== null) return splitStacked ? "pills" : "rail";
  return compact ? "pills" : "rail";
}

interface SectionNavLinkProps {
  item: SectionNavItem;
  shape: "rail" | "pills";
  active: boolean;
  testId?: string;
  onJump: (id: string) => void;
}

/** 一项:真锚点(`#id`),修饰键 / 中键照常走浏览器;普通点击改为测量过的平滑跳转。 */
function SectionNavLink({ item, shape, active, testId, onJump }: SectionNavLinkProps) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onJump(item.id);
  };
  const state = ITEM_STATE[shape];
  return (
    <li className={shape === "pills" ? "shrink-0" : undefined}>
      <a
        href={`#${item.id}`}
        aria-current={active ? "location" : undefined}
        data-section-id={item.id}
        data-test-id={testId ? `${testId}-${item.key ?? item.id}` : undefined}
        className={`${shape === "rail" ? RAIL_ITEM : PILL_ITEM} ${active ? state.active : state.idle}`}
        onClick={onClick}
      >
        {item.label}
      </a>
    </li>
  );
}

/** 把量到的 sticky `top` 与列尾空白写回 CSS 变量(各自的读者见 `section-nav-dom.ts`)。 */
function useNavVariables(navRef: RefObject<HTMLElement | null>, ids: readonly string[], metrics: ScrollSpyMetrics): void {
  const last = ids[ids.length - 1];
  // 两条变量都写在别人的节点上:卸载、换目标或重写前由清理函数摘掉。
  useLayoutEffect(
    // 页眉量不到时不写,`var()` 的兜底值接着用;量到时目录顶边与分区落点对齐(页眉下沿 + 16px)。
    () => writeNavTop(navRef.current, metrics.headerOffset > 0 ? metrics.stickyTop + SECTION_OFFSET_PX : null),
    [navRef, metrics.headerOffset, metrics.stickyTop],
  );
  // 每次渲染都重写(便宜):分区重挂后末节的父节点可能换了人,重收节点时 hook 会让目录重渲染。
  useLayoutEffect(() => writeTail(last, metrics.tailSpace));
}

export interface SectionNavTailProps {
  testId?: string;
}

/** 分区列末尾的空白(高度 = `useScrollSpy` 量出的列尾空白);放在最后一个分区之后、同一个父节点里。 */
function SectionNavTail({ testId }: SectionNavTailProps) {
  return <div aria-hidden="true" data-part="section-nav-tail" data-test-id={testId} className="h-[var(--easy-section-tail,0px)] shrink-0" />;
}

export const SectionNav = Object.assign(memo(SectionNavImpl), { Tail: SectionNavTail });

