"use client";

import { Breadcrumb as AntdBreadcrumb } from "antd";
import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { ActionMenu } from "../primitives/action-menu";
import { useIsPhone } from "../primitives/use-media-query";
import { RouterLink } from "../router/router";
import { useDefaultLabels } from "../use-default-labels";
import { BREADCRUMB_LABEL_CATALOG, type BreadcrumbLabels } from "./misc-widget-labels";

/*
 * 面包屑:antd Breadcrumb 薄适配。只在层级很深(≥3 层)、用户需要跳回任意上级时用;
 * 普通详情页用 PageHeader 的单个返回链接(默认)。链接一律走 RouterLink(宿主经 EasyRouterProvider 注入 Link),折叠菜单里的层级也一样。
 * 手机端超过 4 层时,首层与末两层保留,中间层级收进「⋯」菜单。
 */

export interface BreadcrumbItem {
  key: string;
  title: ReactNode;
  /** 纯文本标题;`title` 不是字符串时供折叠菜单使用。 */
  textValue?: string;
  href?: string;
}

export interface BreadcrumbProps {
  /** 从根到当前页;最后一项是当前页(不渲染成链接)。 */
  items: readonly BreadcrumbItem[];
  "aria-label"?: string;
  labels?: Partial<BreadcrumbLabels>;
  locale?: UiLocale;
  className?: string;
  /** 根 → `data-test-id`;每项 `${testId}-item-${key}`,折叠菜单 `${testId}-more`。 */
  testId?: string;
}

type Slot = { kind: "item"; item: BreadcrumbItem; current: boolean } | { kind: "more"; hidden: readonly BreadcrumbItem[] };

/** 手机端且超过 4 层:首层 + ⋯ + 末两层(恰好 4 层时折叠省不出位置)。 */
export function breadcrumbSlots(items: readonly BreadcrumbItem[], collapse: boolean): Slot[] {
  const last = items.length - 1;
  const asItem = (item: BreadcrumbItem, index: number): Slot => ({ kind: "item", item, current: index === last });
  if (!collapse || items.length <= 4) return items.map(asItem);
  return [asItem(items[0]!, 0), { kind: "more", hidden: items.slice(1, -2) }, ...items.slice(-2).map((item, i) => asItem(item, last - 1 + i))];
}

function textOf(item: BreadcrumbItem): string {
  return item.textValue ?? (typeof item.title === "string" ? item.title : item.key);
}

interface SlotViewArgs { labels: BreadcrumbLabels; testId?: string }

function renderSlot(slot: Slot, { labels, testId }: SlotViewArgs): ReactNode {
  if (slot.kind === "more") {
    const menuItems = slot.hidden.map((item) => ({ key: item.key, label: textOf(item), href: item.href }));
    return <ActionMenu items={menuItems} labels={{ more: labels.more }} size="sm" testId={testId ? `${testId}-more` : undefined} />;
  }
  const itemTestId = testId ? `${testId}-item-${slot.item.key}` : undefined;
  if (slot.current || !slot.item.href) {
    return <span aria-current={slot.current ? "page" : undefined} className={slot.current ? "text-ink" : "text-ink-soft"} data-test-id={itemTestId}>{slot.item.title}</span>;
  }
  return <RouterLink href={slot.item.href} testId={itemTestId} className="text-ink-soft hover:text-ink">{slot.item.title}</RouterLink>;
}

export function Breadcrumb({ items, labels, locale, className, testId, ...rest }: BreadcrumbProps) {
  const text = useDefaultLabels(BREADCRUMB_LABEL_CATALOG, labels, locale);
  const slots = breadcrumbSlots(items, useIsPhone());
  const view: SlotViewArgs = { labels: text, testId };
  return (
    <AntdBreadcrumb
      aria-label={rest["aria-label"] ?? text.label}
      className={className}
      data-test-id={testId}
      items={slots.map((slot) => ({ key: slot.kind === "more" ? "__more" : slot.item.key, title: renderSlot(slot, view) }))}
    />
  );
}
