"use client";

import { useMemo, type ReactNode } from "react";
import { useAppClock } from "../clock";
import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { EmptyState } from "../primitives/empty-state";
import { ClientTable, type ClientTablePagination } from "../table/client-table";
import { numericColumn } from "../table/column-presets-value";
import { StackedCell } from "../table/stacked-cell";
import type { MobileColumn } from "../table/table-columns";
import type { EnterpriseUsageLabels, UsagePageRow, UsagePersonRow } from "./types";
import { durationText, lastActiveText } from "./usage-format";
import { pageText, reportDay } from "./usage-model";

const PAGE_SIZE = 20;

interface Common {
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  testId: string;
}

type PageLabel = ((path: string) => string | null) | undefined;

const plain = (text: string, soft = false) => <span className={`whitespace-nowrap tabular-nums${soft ? " text-ink-soft" : ""}`}>{text}</span>;

/** 行多于一页才分页;一页以内不画分页条。 */
function pagination(rows: number): false | ClientTablePagination {
  return rows > PAGE_SIZE ? { pageSize: PAGE_SIZE, showSizeChanger: false } : false;
}

interface PageCellProps {
  row: UsagePageRow;
  pageLabel: PageLabel;
  onOpen?: (row: UsagePageRow) => void;
  testId: string;
}

/** 页面名(有名字时路径作次行);有页面明细时页面名是行内链接(文字贴盒边,与列头、次行对齐;读屏可达、桌面行与手机卡片都看得出可点)。 */
function PageCell({ row, pageLabel, onOpen, testId }: PageCellProps) {
  const text = pageText(row.path, pageLabel);
  const primary = onOpen ? (
    <Button variant="link" inline size="xs" onClick={() => onOpen(row)} testId={`${testId}-open-${row.path}`}>
      {text.primary}
    </Button>
  ) : (
    text.primary
  );
  return <StackedCell primary={primary} primaryTitle={text.primary} secondary={text.secondary ?? undefined} />;
}

function durationColumn<T extends { visibleSeconds: number }>(labels: EnterpriseUsageLabels, locale: UiLocale): MobileColumn<T> {
  return { title: labels.visibleTime, key: "visibleSeconds", align: "right", width: 112, render: (_v, row) => plain(durationText(row.visibleSeconds, locale)) };
}

interface PageColumnsArgs {
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  pageLabel: PageLabel;
  onOpen?: (row: UsagePageRow) => void;
  /** 个人明细里的页面表不列人数(恒为 1)。 */
  withPeople: boolean;
  testId: string;
}

function pageColumns({ labels, locale, pageLabel, onOpen, withPeople, testId }: PageColumnsArgs): MobileColumn<UsagePageRow>[] {
  const columns: MobileColumn<UsagePageRow>[] = [
    { title: labels.page, key: "path", mobile: "title", render: (_v, row) => <PageCell row={row} pageLabel={pageLabel} onOpen={onOpen} testId={testId} /> },
  ];
  if (withPeople) {
    columns.push(numericColumn({ title: labels.pagePeople, key: "people" }, { pick: (row: UsagePageRow) => row.people, format: "integer", width: 96 }));
  }
  columns.push(
    numericColumn({ title: labels.pageViews, key: "pageViews" }, { pick: (row: UsagePageRow) => row.pageViews, format: "integer", width: 96 }),
    durationColumn<UsagePageRow>(labels, locale),
  );
  return columns;
}

/** 页面排行:页面名(有名字时路径作次行)· 人数 · 访问次数 · 使用时长;有页面明细时页面名与整行打开页面明细。 */
export function UsagePagesTable({ rows, pageLabel, onOpen, withPeople = true, labels, locale, testId }: Common & {
  rows: readonly UsagePageRow[];
  pageLabel: PageLabel;
  onOpen?: (row: UsagePageRow) => void;
  withPeople?: boolean;
}) {
  const columns = useMemo(
    () => pageColumns({ labels, locale, pageLabel, onOpen, withPeople, testId }),
    [labels, locale, pageLabel, onOpen, withPeople, testId],
  );
  return (
    <ClientTable<UsagePageRow>
      testId={testId}
      rowKey="path"
      columns={columns}
      rows={rows}
      pagination={pagination(rows.length)}
      onRowActivate={onOpen}
      locale={locale}
      empty={<EmptyState size="compact" title={labels.noRows} />}
    />
  );
}

interface PeopleColumnsArgs {
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  pageLabel: PageLabel;
  onOpen?: (row: UsagePersonRow) => void;
  /** 页面明细里的人员表不再列常用页面(就是这个页面)。 */
  withTopPage: boolean;
  /** 「今年」(报表时区,按宿主时钟):最近使用是今年的不写年份。 */
  currentYear: number;
  testId: string;
}

function nameCell(row: UsagePersonRow, onOpen: ((row: UsagePersonRow) => void) | undefined, testId: string): ReactNode {
  if (!onOpen) return <span className="whitespace-nowrap">{row.name}</span>;
  return (
    <Button variant="link" inline size="xs" onClick={() => onOpen(row)} testId={`${testId}-open-${row.accountId}`}>
      {row.name}
    </Button>
  );
}

function peopleColumns({ labels, locale, pageLabel, onOpen, withTopPage, currentYear, testId }: PeopleColumnsArgs): MobileColumn<UsagePersonRow>[] {
  const columns: MobileColumn<UsagePersonRow>[] = [
    { title: labels.personName, key: "name", mobile: "title", render: (_v, row) => nameCell(row, onOpen, testId) },
    numericColumn({ title: labels.pageViews, key: "pageViews" }, { pick: (row: UsagePersonRow) => row.pageViews, format: "integer", width: 96 }),
    numericColumn({ title: labels.activeDays, key: "activeDays" }, { pick: (row: UsagePersonRow) => row.activeDays, format: "integer", width: 96 }),
    durationColumn<UsagePersonRow>(labels, locale),
    { title: labels.lastActive, key: "lastActiveAt", width: 136, render: (_v, row) => plain(lastActiveText(row.lastActiveAt, locale, currentYear)) },
  ];
  if (withTopPage) {
    columns.push({ title: labels.topPage, key: "topPath", render: (_v, row) => plain(pageText(row.topPath, pageLabel).primary, true) });
  }
  return columns;
}

/** 人员:姓名 · 访问次数 · 活跃天数 · 使用时长 · 最近使用 · 常用页面;给了 `onOpen` 时姓名与整行打开个人明细。 */
export function UsagePeopleTable({ rows, pageLabel, onOpen, withTopPage = true, labels, locale, testId }: Common & {
  rows: readonly UsagePersonRow[];
  pageLabel: PageLabel;
  onOpen?: (row: UsagePersonRow) => void;
  withTopPage?: boolean;
}) {
  const currentYear = Number(reportDay(useAppClock().now()).slice(0, 4));
  const columns = useMemo(
    () => peopleColumns({ labels, locale, pageLabel, onOpen, withTopPage, currentYear, testId }),
    [labels, locale, pageLabel, onOpen, withTopPage, currentYear, testId],
  );
  return (
    <ClientTable<UsagePersonRow>
      testId={testId}
      rowKey="accountId"
      columns={columns}
      rows={rows}
      pagination={pagination(rows.length)}
      onRowActivate={onOpen}
      locale={locale}
      empty={<EmptyState size="compact" title={labels.noRows} />}
    />
  );
}
