import { EasyAntdProviderZh } from "@easy-enterprise/ui/antd/provider-zh";
import { EmptyState } from "@easy-enterprise/ui/primitives/empty-state";
import { Toaster } from "@easy-enterprise/ui/primitives/toaster";
import { Component, lazy, Suspense, useState, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";

import { GalleryNav, GalleryPageHeader, GalleryToolbar } from "./app-chrome";
import { useGalleryRoute } from "./demo";
import { findGalleryPage, GALLERY_PAGES } from "./registry";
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

function PageStage({ page, width }: { page: GalleryPage | undefined; width: GalleryWidth }) {
  // 手机宽度:舞台固定 390px;舞台是工作区容器,ws-* 变体按它的宽度生效。
  const frame = width === "phone" ? "w-[390px] max-w-full border border-hairline bg-paper p-4" : "w-full";
  return (
    <div className={`easy-workspace mx-auto min-w-0 ${frame}`} data-test-id="gallery-stage" data-width={width === "phone" ? "390" : "fluid"}>
      {page ? <LoadedPage page={page} /> : <EmptyState kind="notFound" size="page" title="页面不存在" testId="gallery-not-found" />}
    </div>
  );
}

function LoadedPage({ page }: { page: GalleryPage }) {
  const Page = lazyPage(page);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <GalleryPageHeader page={page} />
      <PageLoadBoundary key={page.id} pageId={page.id}>
        <Suspense fallback={<div className="text-body text-ink-faint">加载中</div>}>
          <div className="flex min-w-0 flex-col gap-8" data-gallery-page={page.id}>
            <Page />
          </div>
        </Suspense>
      </PageLoadBoundary>
    </div>
  );
}

export function App() {
  const route = useGalleryRoute();
  const [width, setWidth] = useState<GalleryWidth>("fluid");
  const activeId = route.id || (GALLERY_PAGES[0]?.id ?? "");
  const page = findGalleryPage(activeId);
  return (
    <EasyAntdProviderZh>
      <div className="min-h-screen bg-paper-deep md:flex">
        <GalleryNav activeId={activeId} />
        <div className="flex min-w-0 flex-1 flex-col">
          <GalleryToolbar activeId={activeId} width={width} onWidthChange={setWidth} />
          <main className="min-w-0 p-4 md:p-6">
            <PageStage page={page} width={width} />
          </main>
        </div>
      </div>
      <Toaster labels={{ dismiss: "关闭" }} />
    </EasyAntdProviderZh>
  );
}
