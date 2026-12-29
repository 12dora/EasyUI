"use client";

import { createContext, useContext, useMemo, type ReactNode, type Ref } from "react";

import { renderRouterLink, type RouterLinkBehavior, type RouterLinkRenderBehavior } from "../router";
import { pickLinkBehavior } from "../router/router";

/**
 * 整卡可点(拉伸链接):Card 给了 `href` / `onClick` 时,卡片标题本身是唯一的点击目标,
 * 标题上的 `::after` 铺满整张卡接住空白处的点击;操作层(CardHeader `toolbar` / `actions`、CardFooter 内容、CardAction)
 * 叠在拉伸层之上,里面的链接 / 按钮各自独立可点、各自是 Tab 停靠点 —— 不会出现 `<a>` 套 `<a>`。
 *
 * 键盘焦点环画在卡片根上(`has-[…:focus-visible]`,只认标题目标),鼠标点击不留环(从不用 focus-within)。
 * StatCard / ListRow 是「整块包成链接」,不能放内部操作;需要内部操作的卡片用这里的拉伸方式。
 */

/**
 * 自定义 `renderLink` 的参数;链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`)给了才出现。
 * 返回的 `<a>` 必须是唯一的根元素(不要再包 span / Fragment 兄弟节点),`className` 原样给它:
 * 卡片的焦点环选择器认的是标题目标包裹层的直接子元素。
 */
export interface CardLinkArgs extends RouterLinkRenderBehavior {
  href: string;
  className: string;
  children: ReactNode;
  testId?: string;
}

/** Card 的点击目标 props;卡片链接可带链接行为字段,省略按宿主路由缺省。 */
export interface CardClickProps extends RouterLinkBehavior {
  /**
   * 给了整张卡就可点:标题渲染为拉伸链接。默认 `RouterLink`(EasyRouterProvider);`renderLink` 单独覆盖。
   * 硬性规则:卡内必须有 `CardHeader`(标题即目标)或 `CardTitleLink`,否则没有点击目标(也没有焦点环)。
   */
  href?: string;
  renderLink?: (args: CardLinkArgs) => ReactNode;
  /** 没有 href 时标题渲染为拉伸按钮(原生 button,Enter / 空格触发)。同样要求卡内有 `CardHeader` 或 `CardTitleLink`。 */
  onClick?: () => void;
}

interface CardClickTarget {
  behavior: RouterLinkBehavior;
  href?: string;
  renderLink?: (args: CardLinkArgs) => ReactNode;
  onClick?: () => void;
  testId?: string;
}

const CardClickContext = createContext<CardClickTarget | null>(null);

/** Card 内部用:由 props 得出点击目标,不可点时为 null;字段不变则引用不变(Context 消费者不跟着重渲染)。 */
export function useCardClickTarget(props: CardClickProps & { testId?: string }): CardClickTarget | null {
  const { href, onClick, renderLink, testId, prefetch, scroll, replace, target, rel } = props;
  return useMemo(() => {
    if (!href && !onClick) return null;
    return { behavior: pickLinkBehavior({ prefetch, scroll, replace, target, rel }), href, renderLink, onClick, testId };
  }, [href, onClick, renderLink, testId, prefetch, scroll, replace, target, rel]);
}

/** 根上的 `data-clickable`:link / button / 不可点时不写。 */
export function cardClickKind(props: CardClickProps): "link" | "button" | undefined {
  if (props.href) return "link";
  return props.onClick ? "button" : undefined;
}

export const CardClickProvider = CardClickContext.Provider;

/** 当前是否位于可点的 Card 内(操作层据此决定是否抬到拉伸层之上)。 */
function useCardClickable(): boolean {
  return useContext(CardClickContext) !== null;
}

/** 可点卡片根上的附加 class:独立层叠上下文 + 只认标题目标的键盘焦点环(外扩 2px,不受卡片自身裁切影响)。 */
export const CARD_CLICKABLE_ROOT =
  "isolate has-[[data-part=card-title-link]>:focus-visible]:outline-2 has-[[data-part=card-title-link]>:focus-visible]:outline-offset-2 has-[[data-part=card-title-link]>:focus-visible]:outline-[rgb(var(--amber))]";

// 拉伸目标:自身不画焦点环(环在卡片根上;`!` 压过全局无层焦点环),不截断(截断在内层 span,否则 ::after 被裁)。
const STRETCH_TARGET =
  "block min-w-0 max-w-full cursor-pointer text-left text-inherit no-underline outline-none! after:absolute after:inset-0 after:content-['']";

const ACTION_LAYER = "relative z-10";

// 操作层(CardHeader action / CardAction):整块抬到拉伸层之上,但只有可交互的后代接点击;
// 纯文字(状态徽标、日期)与空白点穿到拉伸层,点了照样打开卡片。class 写成字面量,Tailwind 才扫得到。
const CARD_ACTION_LAYER =
  "relative z-10 pointer-events-none [&_:is(a,button,input,select,textarea,summary,label,[role=button],[tabindex])]:pointer-events-auto";

// 页脚:逐个子元素抬层,同样只有可交互后代接点击。
const FOOTER_ACTION_LAYER =
  "*:relative *:z-10 *:pointer-events-none [&_:is(a,button,input,select,textarea,summary,label,[role=button],[tabindex])]:pointer-events-auto";

/** CardBody `scroll` 用:可点卡片里滚动正文抬到拉伸层之上(否则 ::after 盖住滚动区,滚不动);否则空串。 */
export function useCardActionLayer(): string {
  return useCardClickable() ? ACTION_LAYER : "";
}

/** CardFooter 用:可点卡片里返回抬层 class,否则空串。 */
export function useCardFooterLayer(): string {
  return useCardClickable() ? FOOTER_ACTION_LAYER : "";
}

export interface CardTitleLinkProps {
  children: ReactNode;
  /** 单行省略(默认 true);截断落在内层 span 上,拉伸层不被裁切。 */
  truncate?: boolean;
  className?: string;
}

/**
 * 卡片标题的点击目标。CardHeader 的标题内部就用它;标题不是 CardHeader 的卡片(如正文里自排的标题)直接放它,
 * 外面按需包 h2/h3。可点的 Card 内渲染拉伸链接(href)或拉伸按钮(onClick);不可点时只是标题文字。
 * 一张卡只放一个。测试 id:`${Card testId}-link`。
 */
export function CardTitleLink({ children, truncate = true, className = "" }: CardTitleLinkProps) {
  const target = useContext(CardClickContext);
  const text = (
    <span className={`block min-w-0 ${truncate ? "truncate" : ""} ${target ? "" : className}`.replace(/\s+/g, " ").trim()} data-part="card-title-text">
      {children}
    </span>
  );
  if (!target) return text;
  return (
    <span className={`block min-w-0 ${className}`.trim()} data-part="card-title-link">
      {renderStretchTarget(target, text)}
    </span>
  );
}

function renderStretchTarget(target: CardClickTarget, children: ReactNode): ReactNode {
  const testId = target.testId ? `${target.testId}-link` : undefined;
  if (target.href) {
    const args: CardLinkArgs = { ...target.behavior, href: target.href, className: STRETCH_TARGET, children, testId };
    return target.renderLink ? target.renderLink(args) : renderRouterLink(args);
  }
  return (
    <button type="button" className={STRETCH_TARGET} onClick={target.onClick} data-test-id={testId}>
      {children}
    </button>
  );
}

export interface CardActionProps {
  as?: "div" | "span";
  /** `data-part` 名称,缺省 `card-action`(CardHeader `toolbar` 传 `card-toolbar`)。 */
  part?: string;
  className?: string;
  testId?: string;
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}

/**
 * 操作层:可点卡片里把内容抬到拉伸层之上(里面的链接 / 按钮 / 复选框各自独立可点)。
 * CardHeader `toolbar` / `actions` 与 CardFooter 已自动抬层;放在正文等其他位置的操作用它包一层。不可点的卡片里不加任何层叠 class。
 */
export function CardAction({ as: Tag = "div", part, className = "", testId, ref, children }: CardActionProps) {
  const clickable = useCardClickable();
  return (
    <Tag
      ref={ref as Ref<HTMLDivElement & HTMLSpanElement>}
      className={`${clickable ? CARD_ACTION_LAYER : ""} ${className}`.trim() || undefined}
      data-part={part ?? "card-action"}
      data-test-id={testId}
    >
      {children}
    </Tag>
  );
}
