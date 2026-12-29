"use client";

/**
 * Card 家族:Card / CardHeader / CardBody / CardFooter(+ card-grid.tsx 的 CardGrid)。
 *
 * 对齐靠结构保证,不靠每页调 class:
 * 1. 同一行的兄弟卡片等高(CardGrid 的网格项 h-full);每张卡都是纵向 flex;标题带有固定最小高度;
 *    页脚 `mt-auto` 贴底,也有固定最小高度。
 * 2. 列表各行共用列表给定的一条前导列宽(见 list-row.tsx),前导控件对齐首行文字。
 * 3. 可选内容在兄弟卡片有它时保留槽高(标题行 / 页脚带始终是最小高度,有无图标、计数、操作都不跳)。
 * 4. 小部件不被拉伸去匹配兄弟卡片的内容高度;并排窗格用一个封顶的、按视口算的高度,内部滚动
 *    (CardBody `scroll`)。
 * 5. 字号只用字号档 token(text-section-title / card-title / body / caption …),行高固定。
 *
 * 尺寸(size,默认 md)—— 页脚最小高与上距 / 内边距 / 槽间距(标题带见 block-header.tsx:sm 14px 无分隔线,md / lg 16px + 发丝线)。
 * sm / md 的间距都随「行距」偏好(紧凑 / 适中 / 宽松),不写死:
 * - sm:min-h-6,上距 `--ui-card-header-pb`(4 / 8 / 12)/ 内边距 `min(--ui-card-pad, 12px)`(8 / 12 / 12,不超过 md)/ 槽间距 `--ui-card-header-pb`(4 / 8 / 12)
 * - md:min-h-8,上距 `--ui-gap-lg`(8 / 12 / 16)/ 内边距 `--ui-card-pad`(8 / 12 / 16)/ 槽间距 `--ui-gap-lg`(8 / 12 / 16)
 * - lg:min-h-8 pt-3 / p-5 / gap-4(固定档,不随行距)
 * CardHeader / CardFooter 通过 context 读取所在 Card 的尺寸,不需要逐层传参。
 * 同一行混放不同尺寸的卡片属于误用:标题带与页脚带高度不同,横线对不齐。
 *
 * 标题带 = BlockHeader(与 Section / FormSection 同一规格):标题 16px semibold,说明在发丝线之上,操作靠右;
 * 发丝线通栏出血到卡片边缘(普通卡片用负外边距抵消内边距,贴边卡片本来就通栏)。
 *
 * `flush`:卡片自身不留水平内边距;其下 `CardHeader`、`CardBody`(默认)与 `CardFooter` 自动补回与卡片同档的水平内边距,
 * 表格 / 分隔线列表由 `<CardBody flush>`(或 Section `bodyFlush`)显式退出内边距、直达卡片左右边缘,不再靠手包一层 `CardInset`。
 *
 * 卡套卡:Card 里不要再放 Card(双层圆角 + 双发丝线)。开发环境下嵌套会 console.error 一次;
 * 分组用 Section / BlockHeader + 分隔线,并列用 CardGrid。
 *
 * 整卡可点(`href` / `onClick`,见 card-click.tsx):标题是拉伸链接 / 按钮,操作层叠在上面;
 * `interactive` 只管悬停上浮,可与 `href` 同用。
 */
export { Card, CardFooter, type CardFooterAlign, type CardFooterProps, type CardOverflow, type CardProps, type CardTone } from "./card-root";
export { CardBleed, CardInset, type CardBleedProps, type CardInsetProps } from "./card-bleed";
export { CardBoundary, CardInsetScope, markCardHeader, useCardInset, useCardLayout, type CardInsetAxes, type CardLayout, type CardPhoneSurface, type CardSize } from "./card-context";
export { CardHeader, type CardHeaderProps, type CardHeaderTitleTag } from "./card-header";
export { useCardHeaderInset } from "./card-header-inset";
export { CardBody, type CardBodyProps } from "./card-body";
export { CardAction, CardTitleLink, type CardActionProps, type CardClickProps, type CardLinkArgs, type CardTitleLinkProps } from "./card-click";
export { CardHeaderActions, isCardHeaderActionList, splitHeaderActions, type CardHeaderAction, type CardHeaderActionsProps } from "./card-header-actions";
export { CardGrid, CardGridItem, cardGridColumnClass, type CardGridProps, type CardGridItemProps, type CardGridResponsiveColumns, type CardGridColumnCount } from "./card-grid";
