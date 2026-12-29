/**
 * 说明类浮层的共用常量(内部模块,不进公开导出):开合时序、与锚点的间距、外观。
 * `HelpPopover`(Field help / InfoTooltip)、`HoverCard`、`TruncatedText` 的全文浮层、图表的 `ChartTooltip` 都从这里取,
 * 不再各写一份 120ms / 6px / 浮层类名。悬停打开缺省不加延迟(说明本来就是用户主动指向时要看的),`HoverCard openDelay` 可按需加。
 */

/** 指针从触发点移到浮层要跨过间距,留一点关闭延迟,浮层里的长说明也能停留阅读。 */
export const POPOVER_HOVER_CLOSE_DELAY_MS = 120;

/** 浮层与锚点之间的间距(px)。 */
export const POPOVER_TOOLTIP_OFFSET = 6;

/** 说明浮层的外观(圆角、描边、底色、字号);阴影由 `PopoverSurface` 统一补上,不经它渲染的浮层自己加 `shadow-raised`。 */
export const TOOLTIP_CLASS =
  "w-max max-w-[min(18rem,calc(100vw-2rem))] rounded-[var(--radius-control)] border border-ink/10 bg-paper px-3 py-2 " +
  "text-left text-caption font-normal normal-case tracking-normal text-ink-soft";

/** 带标题 / 可交互的悬停浮层(`HoverCard`):同一外观,放宽到 22rem 容纳列表与链接,正文转主文字色。 */
export const HOVER_CARD_CLASS =
  "w-max max-w-[min(22rem,calc(100vw-2rem))] rounded-[var(--radius-control)] border border-ink/10 bg-paper px-3 py-2 " +
  "text-left text-caption font-normal normal-case tracking-normal text-ink";
