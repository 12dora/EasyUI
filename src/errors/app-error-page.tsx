"use client";

/**
 * 现成的错误页:`AppErrorState size="page"` + 「返回上一页」「返回首页」(给了 `retry` 再加重试)。
 * 404、路由级错误页与 `global-error` 共用;不依赖任何 Provider,不牵连 antd 与外壳。Next 接法见 `docs/NEXT.md`。
 *
 *   import { AppErrorPage } from "@easy-enterprise/ui/app-error-page";
 */

import { useSyncExternalStore, type ReactNode } from "react";

import { AppErrorState, type AppErrorKind } from "../primitives/app-error-state";
import { Button } from "../primitives/button";
import { useEasyRouter } from "../router/router";
import { useUiLocale } from "../ui-locale";
import { localeHref } from "../url/locale-href";
import { useDefaultLabels } from "../use-default-labels";
import { APP_ERROR_PAGE_LABEL_CATALOG } from "./app-error-page-labels";

export interface AppErrorPageRetry {
  onRetry: () => void;
  busy?: boolean;
  /** 缺省「重试」/ "Try again"。 */
  label?: ReactNode;
}

export interface AppErrorPageProps {
  kind: AppErrorKind;
  /** 站点语言段:决定文案与缺省首页地址;缺省取 `UiLocaleProvider`。`global-error` 在 Provider 之外,须传。 */
  locale?: string;
  /** 「返回首页」的地址;缺省 `/<locale>/app`。 */
  homeHref?: string;
  /** 渲染在外壳内容区:外壳已有 `<main>`,这里只给块级容器。 */
  inShell?: boolean;
  /** 错误编号(如 Next 的 `digest`),便于与服务端日志对账。 */
  requestId?: string;
  /** 给了就以重试为主按钮;否则主按钮是「返回首页」。 */
  retry?: AppErrorPageRetry;
  title?: ReactNode;
  description?: ReactNode;
  /** 根 `${testId}`;派生 `-state`、`-back`、`-home`。缺省 `app-error-page`。 */
  testId?: string;
}

const subscribe = () => () => undefined;
const hasPreviousPage = () => window.history.length > 1;
const notYetKnown = () => false;

/** 有上一页才给「返回上一页」。服务端与水合首帧看不到历史记录,先不画,水合后补上。 */
const useHasPreviousPage = () => useSyncExternalStore(subscribe, hasPreviousPage, notYetKnown);

function ErrorPageActions({ back, home, homeHref, primaryHome, testId }: { back: string; home: string; homeHref: string; primaryHome: boolean; testId: string }) {
  const canGoBack = useHasPreviousPage();
  const router = useEasyRouter();
  return (
    <>
      {canGoBack && (
        <Button variant="outline" onClick={router.back} testId={`${testId}-back`}>
          {back}
        </Button>
      )}
      <Button variant={primaryHome ? "primary" : "outline"} href={homeHref} testId={`${testId}-home`}>
        {home}
      </Button>
    </>
  );
}

/** 外壳内已有 `<main>`,只给块级容器;单独成页时自带 `<main>` 并竖向居中。 */
function ErrorPageFrame({ inShell, testId, children }: { inShell?: boolean; testId: string; children: ReactNode }) {
  if (inShell) return <div className="w-full" data-test-id={testId}>{children}</div>;
  return <main className="flex min-h-dvh w-full items-center px-4" data-test-id={testId}>{children}</main>;
}

/** 缺省首页 `/<locale>/app`;语言取属性,其次 `UiLocaleProvider`。 */
function useHomeHref(homeHref: string | undefined, locale: string | undefined): string {
  const context = useUiLocale();
  return homeHref ?? localeHref(locale ?? context ?? "", "/app");
}

export function AppErrorPage({ kind, locale, homeHref, inShell, requestId, retry, title, description, testId = "app-error-page" }: AppErrorPageProps) {
  const labels = useDefaultLabels(APP_ERROR_PAGE_LABEL_CATALOG, null, locale);
  const home = useHomeHref(homeHref, locale);
  const copy = { ...labels.kinds[kind], ...(title !== undefined && { title }), ...(description !== undefined && { description }) };
  return (
    <ErrorPageFrame inShell={inShell} testId={testId}>
      <AppErrorState
        testId={`${testId}-state`}
        kind={kind}
        size="page"
        title={copy.title}
        description={copy.description}
        requestId={requestId}
        requestIdLabel={labels.requestId}
        retry={retry && { ...retry, label: retry.label ?? labels.retry }}
        actions={<ErrorPageActions back={labels.back} home={labels.home} homeHref={home} primaryHome={!retry} testId={testId} />}
      />
    </ErrorPageFrame>
  );
}
