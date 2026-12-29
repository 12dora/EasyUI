import { EasyAntdProviderZh } from "@easy-enterprise/ui/antd/provider-zh";
import { AppearanceProvider, DEFAULT_SITE_APPEARANCE, type ColorScheme, type SiteAppearanceSettings } from "@easy-enterprise/ui/appearance";
import { EmptyState } from "@easy-enterprise/ui/primitives/empty-state";
import { Toaster } from "@easy-enterprise/ui/primitives/toaster";
import { Component, lazy, Suspense, useMemo, useState, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";

import { GalleryNav, GalleryPageHeader, GalleryToolbar } from "./app-chrome";
import { useGalleryDevMode, useGalleryRoute } from "./demo";
import { DEFAULT_PAGE_ID, findGalleryPage } from "./registry";
import type { GalleryPage, GalleryWidth } from "./types";

// 每页只创建一次 lazy 组件:切回来时不再重新挂载 Suspense 边界。
const LAZY_PAGES = new Map<string, LazyExoticComponent<ComponentType>>();

/** 页面分包加载失败(整页重载一次之后仍失败,见 main.tsx):显式失败态(带原因),不让整棵树卸成空白。 */
class PageLoadBoundary extends Component<{ pageId: string; children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  render() {
    if (this.state.error === null) return this.props.children;
    const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error);
    return (
      <div className="text-body text-ink-soft" data-gallery-load-failed={this.props.pageId}>
        页面加载失败:{message}
      </div>
    );
  }
}

function lazyPage(page: GalleryPage): LazyExoticComponent<ComponentType> {
  let component = LAZY_PAGES.get(page.id);
  if (!component) {
    component = lazy(page.load);
    LAZY_PAGES.set(page.id, component);
  }
  return component;
}

/** 从 hash 查询参数读外观明暗(`?scheme=dark|light`);未指定返回 undefined,让 AppearanceProvider 保持被动。 */
function schemeParamOf(params: URLSearchParams): ColorScheme | null {
  const value = params.get("scheme");
  return value === "dark" || value === "light" ? value : null;
}

function LoadedPage({ page, bare }: { page: GalleryPage; bare: boolean }) {
  const Page = lazyPage(page);
  const full = Boolean(page.fullViewport);
  const pageClass = full ? (bare ? "h-dvh min-w-0" : "h-full min-w-0 [&>div]:h-full") : "flex min-w-0 flex-col gap-8";
  const body = (
    <PageLoadBoundary key={page.id} pageId={page.id}>
      <Suspense fallback={<div className="p-4 text-body text-ink-faint">加载中</div>}>
        <div className={pageClass} data-gallery-page={page.id}>
          <Page />
        </div>
      </Suspense>
    </PageLoadBoundary>
  );
  if (bare || full) return body;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <GalleryPageHeader page={page} />
      {body}
    </div>
  );
}

function PageStage({ page, width, bare }: { page: GalleryPage | undefined; width: GalleryWidth; bare: boolean }) {
  const full = Boolean(page?.fullViewport);
  const phoneFrame = full ? "h-full w-[390px] max-w-full border-x border-hairline bg-paper" : "w-[390px] max-w-full border border-hairline bg-paper p-4";
  const fluidFrame = full ? "h-full w-full" : "w-full";
  const frame = width === "phone" ? phoneFrame : fluidFrame;
  return (
    <div className={`easy-workspace mx-auto min-w-0 ${frame}`} data-test-id="gallery-stage" data-width={width === "phone" ? "390" : "fluid"}>
      {page ? <LoadedPage page={page} bare={bare} /> : <EmptyState kind="notFound" size="page" title="页面不存在" testId="gallery-not-found" />}
    </div>
  );
}

interface GalleryShellProps {
  activeId: string;
  page: GalleryPage | undefined;
  width: GalleryWidth;
  onWidthChange: (next: GalleryWidth) => void;
  devMode: boolean;
}

function GalleryShell({ activeId, page, width, onWidthChange, devMode }: GalleryShellProps) {
  const full = Boolean(page?.fullViewport);
  const mainClass = full ? "h-[calc(100dvh-3rem)] min-w-0 overflow-hidden" : "min-w-0 p-4 md:p-6";
  return (
    <div className="min-h-screen bg-paper-deep md:flex">
      <GalleryNav activeId={activeId} devMode={devMode} />
      <div className="flex min-w-0 flex-1 flex-col">
        <GalleryToolbar activeId={activeId} width={width} onWidthChange={onWidthChange} devMode={devMode} />
        <main className={mainClass}>
          <PageStage page={page} width={width} bare={false} />
        </main>
      </div>
    </div>
  );
}

export function App() {
  const route = useGalleryRoute();
  const devMode = useGalleryDevMode(route.params);
  const [width, setWidth] = useState<GalleryWidth>("fluid");
  const activeId = route.id || DEFAULT_PAGE_ID;
  const page = findGalleryPage(activeId);
  const bare = route.params.get("bare") === "1";
  const scheme = schemeParamOf(route.params);
  const siteAppearance = useMemo<SiteAppearanceSettings | undefined>(
    () => (scheme ? { ...DEFAULT_SITE_APPEARANCE, colorScheme: scheme } : undefined),
    [scheme],
  );
  const bareClass = page?.fullViewport ? "min-h-dvh bg-paper" : "min-h-dvh bg-paper-deep p-6";
  return (
    <AppearanceProvider site={siteAppearance}>
      <EasyAntdProviderZh>
        {bare ? (
          <div className={bareClass}>
            <PageStage page={page} width="fluid" bare />
          </div>
        ) : (
          <GalleryShell activeId={activeId} page={page} width={width} onWidthChange={setWidth} devMode={devMode} />
        )}
        <Toaster labels={{ dismiss: "关闭" }} />
      </EasyAntdProviderZh>
    </AppearanceProvider>
  );
}
