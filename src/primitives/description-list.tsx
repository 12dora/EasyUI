"use client";

import { useId, type ReactNode } from "react";
import { DEFAULT_TABLE_DEFAULTS, useTableDefaults } from "../table-defaults";
import { Button, type ButtonProps } from "./button";
import {
  cn,
  isDivided,
  isEmpty,
  itemClass,
  labelClass,
  listClass,
  needsSizeContainer,
  SIZE_CONTAINER_CLASS,
  surfaceClass,
  valueClass,
  wideModes,
  type DescriptionItem,
  type DescriptionListColumns,
  type DescriptionListLayout,
  type DescriptionListSize,
  type DescriptionListSurface,
  type DescriptionListVariant,
  type ListShape,
} from "./description-list-classes";
import { hasContent } from "./has-content";
import { PageHeaderFactsProvider, useInPageHeaderFacts } from "./page-header-facts-context";

export { DESCRIPTION_LABEL_WIDTH } from "./description-list-classes";
export type {
  DescriptionItem,
  DescriptionListColumns,
  DescriptionListLayout,
  DescriptionListSize,
  DescriptionListSurface,
  DescriptionListVariant,
} from "./description-list-classes";

export interface CaptionLinkProps extends Pick<ButtonProps, "href" | "onClick" | "disabled" | "testId" | "className"> {
  children: ReactNode;
}

/**
 * 卡片里的次要链接(「查看审批」、空值旁的「填写」):caption 字号,不超过旁边的值。
 * 不要用默认 `<a>` / 未写 size 的 Button,那些会比清单正文更大。
 */
export function CaptionLink({ children, href, onClick, disabled, testId, className }: CaptionLinkProps) {
  return (
    <Button variant="link" size="xs" href={href} onClick={onClick} disabled={disabled} testId={testId} className={className}>
      {children}
    </Button>
  );
}

/**
 * 名值清单(详情页基本信息、审批摘要、页头 `facts`、规格表):`<dl>` + 每项 `div` 包 `dt` / `dd`。
 * - `horizontal`(缺省,Ant Descriptions 式):名左值右,名列宽 `--description-label-width`(缺省 8rem,清单或祖先上可覆盖);
 *   清单自身窄于 21rem 时名上值下(手机卡片里值列不被挤窄)。`columns=2` 时按自身宽度切列:窄于 44rem 1 列、
 *   ≥ 44rem 2 列(两列各放得下名 8rem + 值 ≥ 12rem)。
 * - `grid`:名上值下;`columns=2` 时按**清单自身**宽度切列:窄于 32rem 1 列、≥ 32rem 2 列(`BREAKPOINTS_REM.descriptionListTwoColumns`,
 *   不看工作区 —— 放在 1/3 宽侧栏卡片里也是 1 列);`span=2` 占满一行。
 * - `stack`:始终 1 列。
 * - `inline`:横向换行,名与值同一基线,用于页头事实行、紧凑详情。
 * 放进 `PageHeader facts` 时(任意嵌套深度的宿主 `*Facts` 包装也算)未写的 `layout` 缺省 `inline`、`size` 缺省 `sm`,
 * 名(`ink-soft`)与值(`ink`)同用 13px / 20px 常规字重(`emphasize` 的值保留自己的样式);显式写别的 `layout` 会被 lint
 * `page-header-slots` 与对齐审计 `page-header-facts` 挡下。页头之外一切照旧(缺省 `horizontal`,名 caption、值 body)。
 * - `pairs`:名左值右两轨网格,名列按最长标签自适应(上限 10rem,超出折行),值占满余宽;手机上同样左右排。
 * `variant="bordered"`:规格表(带边框网格、名格浅底,替代 antd `Descriptions bordered`);列数随 `columns`,
 * `stack` / `pairs` 为 1 列;清单自身窄于 18rem 时每格名在上、值在下,宽了名值左右排(名格固定 8rem)。
 * 两列清单与规格表外包一层尺寸容器 `div.easy-dl`(纯 CSS 容器查询,SSR 首屏不跳):`className` / `surface` 落在外包层
 * (容器量的是宿主排版的元素),`testId` 仍在 `<dl>` 上。
 * `divided`:plain 的 `horizontal` / `grid` / `stack` 行与行之间画发丝线(多列时每一行;`span=2` 项同理),首行之上、末行之下不画;
 * 行距由项的上下内边距承担,清单外沿不变。`bordered`(自带网格线)/ `inline` / `pairs` 忽略;`<dl>` 带 `data-divided`。
 * `surface="inset"`:整块放进浅底圆角面板(卡片里嵌一段摘要)。
 * `title` 给整块加节标题(`false` / `null` / 空串不出标题);`sections` 分节,每节一个标题 + 一个 `<dl>`(与 `items` 二选一)。
 * 标题层级 `headingLevel` 按所在页面大纲选(缺省 3;放在 h3 卡片标题下用 4)。
 * 每项 `hideOnPhone`:手机上不显示(页头事实行只留关键几项)。
 * 空值(`null` / `undefined` / `""`)显示弱化占位,缺省跟随 `TableDefaultsProvider` 的 `emptyPlaceholder`;
 * `false` / `0` 算值不算空(布尔请宿主格式化成「是 / 否」,React 不渲染 `false`)。
 * 值可折行(`break-words`),手机上不横向溢出;要单行截断由宿主在 `value` 里用 `TruncatedText`。
 * testId:根 `testId`;项 `${testId}-item-<key>`(分节时 key 须全局唯一);标题 `${testId}-title`;
 * 分节 `${testId}-section-<key>` / `-title`;有标题或分节时 `<dl>` 为 `${testId}-list` / `${testId}-section-<key>-list`。
 */
export interface DescriptionSection {
  key: string;
  title: ReactNode;
  items: readonly DescriptionItem[];
}

export type DescriptionListHeadingLevel = 2 | 3 | 4;

interface DescriptionListBaseProps {
  /** 缺省 `"horizontal"`(名左值右,窄容器堆叠);在 `PageHeader facts` 里缺省 `"inline"`。KPI / 营销块用 `grid`(名上值下)。 */
  layout?: DescriptionListLayout;
  /** `grid` / `bordered` 列数;`2` = 清单自身窄于 32rem 时 1 列、宽了 2 列。缺省 2。 */
  columns?: DescriptionListColumns;
  /** `sm` 收紧间距。缺省 `md`;在 `PageHeader facts` 里缺省 `sm`。 */
  size?: DescriptionListSize;
  /** 缺省 `plain`;`bordered` = 规格表。 */
  variant?: DescriptionListVariant;
  /** 缺省 `none`;`inset` = 内嵌浅底面板。 */
  surface?: DescriptionListSurface;
  /** `title` / 分节标题的层级,按所在页面的大纲选择;默认 3。 */
  headingLevel?: DescriptionListHeadingLevel;
  /** 缺省 false;true = plain 清单的行(多列时每一行)之间画发丝线,首行之上、末行之下不画。`bordered` / `inline` / `pairs` 忽略。 */
  divided?: boolean;
  /** 空值占位;缺省 `TableDefaultsProvider` 的 `emptyPlaceholder`(「—」)。 */
  fallback?: ReactNode;
  className?: string;
  testId?: string;
}

export type DescriptionListProps = DescriptionListBaseProps &
  (
    | { items: readonly DescriptionItem[]; title?: ReactNode; sections?: never }
    | { sections: readonly DescriptionSection[]; items?: never; title?: never }
  );

function part(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

interface ListProps {
  items: readonly DescriptionItem[];
  shape: ListShape;
  empty: ReactNode;
  /** 项 testId 前缀(组件根 testId)。 */
  itemTestId?: string;
  className?: string;
  testId?: string;
  labelledBy?: string;
}

function List({ className, ...props }: ListProps) {
  // 容器查询不能作用于自身:两列 / 规格表 / 横排外包一层尺寸容器,`dl-row` / `dl-hrow` / `dl-2col` / `dl-h2col` 变体按它的宽切换。
  // 宿主的 className(定位、限宽、inset 面板)落在外包层上:容器量的就是宿主排版的那个元素。
  if (!needsSizeContainer(props.shape)) return <ListBody {...props} className={className} />;
  return (
    <div className={cn(SIZE_CONTAINER_CLASS, className)}>
      <ListBody {...props} />
    </div>
  );
}

function ListBody({ items, shape, empty, itemTestId, className, testId, labelledBy }: ListProps) {
  const wide = wideModes(shape, items);
  return (
    <dl
      className={cn(listClass(shape), className)}
      aria-labelledby={labelledBy}
      data-layout={shape.layout}
      data-size={shape.size}
      data-variant={shape.variant}
      data-divided={isDivided(shape) ? "" : undefined}
      data-test-id={testId}
    >
      {items.map((item) => (
        <div
          key={item.key}
          className={itemClass(shape, item, wide.get(item.key) ?? "none")}
          data-emphasize={item.emphasize ? "" : undefined}
          data-hide-on-phone={item.hideOnPhone ? "" : undefined}
          data-test-id={part(itemTestId, `item-${item.key}`)}
        >
          <dt className={labelClass(shape)}>{item.label}</dt>
          <dd className={valueClass(shape, item.emphasize)}>
            {/* 值里再嵌 DescriptionList 时不继承事实行缺省,回到横排 */}
            <PageHeaderFactsProvider value={false}>
              {isEmpty(item.value) ? <span className="text-ink-faint">{empty}</span> : item.value}
            </PageHeaderFactsProvider>
          </dd>
        </div>
      ))}
    </dl>
  );
}

const TITLE = "text-card-title font-semibold text-ink";

interface TitledProps extends Omit<ListProps, "testId" | "labelledBy" | "className"> {
  title: ReactNode;
  headingLevel: DescriptionListHeadingLevel;
  testId?: string;
  className?: string;
}

/** 一节:标题 + `<dl>`,`<dl>` 以标题为可读名。 */
function TitledList({ title, headingLevel, testId, className, ...list }: TitledProps) {
  const titleId = useId();
  const Heading = `h${headingLevel}` as const;
  return (
    <section className={cn("flex min-w-0 flex-col gap-2", className)} aria-labelledby={titleId} data-test-id={testId}>
      <Heading id={titleId} className={TITLE} data-test-id={part(testId, "title")}>
        {title}
      </Heading>
      <List {...list} labelledBy={titleId} testId={part(testId, "list")} />
    </section>
  );
}

/** 空值占位:`fallback` → `TableDefaultsProvider` → 库缺省「—」。 */
function useEmptyPlaceholder(fallback: ReactNode): ReactNode {
  const defaults = useTableDefaults();
  return fallback ?? defaults.emptyPlaceholder ?? DEFAULT_TABLE_DEFAULTS.emptyPlaceholder;
}

/** 缺省值:页头事实行里 `layout` 缺省 `inline`、`size` 缺省 `sm`,其余处 `horizontal` / `md`;显式传入的永远优先。 */
function shapeOf(
  { layout, columns = 2, size, variant = "plain", divided = false }: DescriptionListBaseProps,
  facts: boolean,
): ListShape {
  return { layout: layout ?? (facts ? "inline" : "horizontal"), size: size ?? (facts ? "sm" : "md"), columns, variant, divided, facts };
}

export function DescriptionList(props: DescriptionListProps) {
  const { surface = "none", headingLevel = 3, fallback, className, testId } = props;
  const empty = useEmptyPlaceholder(fallback);
  const shape = shapeOf(props, useInPageHeaderFacts());
  const size = shape.size;
  const rootClass = cn(surfaceClass(surface, size), className);
  const common = { shape, empty, itemTestId: testId, headingLevel };

  if (props.sections) {
    return (
      <div className={cn("flex min-w-0 flex-col gap-5", rootClass)} data-test-id={testId}>
        {props.sections.map((section) => (
          <TitledList key={section.key} {...common} title={section.title} items={section.items} testId={part(testId, `section-${section.key}`)} />
        ))}
      </div>
    );
  }
  if (hasContent(props.title)) {
    return <TitledList {...common} title={props.title} items={props.items} testId={testId} className={rootClass} />;
  }
  return <List shape={shape} empty={empty} itemTestId={testId} items={props.items} className={rootClass || undefined} testId={testId} />;
}
