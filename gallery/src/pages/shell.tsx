import { Card, CardBody, CardHeader, PageHeader, Switch } from "@easy-enterprise/ui";
import {
  AppShell,
  MobileNav,
  NavIntentProvider,
  NavigationProgress,
  Topbar,
  useNavIntent,
  type NavPanel,
} from "@easy-enterprise/ui/shell";
import { useEffect, useMemo, useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { BrandMark, SHELL_LABELS, ShellActions, buildNavModel, pageTitleOf, renderMemoryLink } from "./shell-parts";

/*
 * 外壳陈列页。AppShell 本身是 h-dvh 的整屏框架,这里把它关进定高演示框(子层 h-full 覆盖 h-dvh)。
 * 侧栏与手机抽屉按**视口**断点切换,陈列站的 390 舞台只收窄工作区 —— 看手机顶栏 / 抽屉要缩窄浏览器窗口。
 */

/** 假路由:点击后按「网络延迟」再落地,期间 useNavIntent 给出 pending,AppShell 挂进度条。 */
function useMemoryRouter(initial: string, delay: number) {
  const [pathname, setPathname] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const push = (href: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPathname(href), delay);
  };
  return { pathname, push };
}

function ShellContent({ title }: { title: string }) {
  return (
    <>
      <PageHeader spaced title={title} dataAsOf="数据截至 10:30" />
      <div className="grid grid-cols-1 gap-4 ws-md:grid-cols-2">
        <Card>
          <CardHeader title="待审批" count={3} />
          <CardBody>
            <p className="text-body text-ink-soft">差旅报销 · 王小明</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="本周合同" count={12} />
          <CardBody>
            <p className="text-body text-ink-soft">新签 8 份,续签 3 份。</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function AppShellDemo() {
  const [slow, setSlow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [twoRows, setTwoRows] = useState(false);
  const router = useMemoryRouter("/workbench", slow ? 1200 : 0);
  const nav = useNavIntent(router.pathname);
  const [openPanelId, setOpenPanelId] = useState<string | null>(null);
  const [prefetched, setPrefetched] = useState<string | null>(null);
  const model = useMemo(() => buildNavModel(nav.path), [nav.path]);
  // 意图 / 预取处理每次渲染都是新函数也没关系:NavIntentProvider 存进 ref,导航不因此重绘。
  const navigate = (href: string) => {
    nav.onIntent(href);
    router.push(href);
  };
  const openPanel = (panel: NavPanel) => {
    setOpenPanelId(panel.id);
    navigate(panel.firstHref);
  };
  return (
    <Demo
      title="AppShell"
      description="桌面:可收起的侧栏(展开 200px ⇄ 窄轨 64px,Ctrl+\ / ⌘\)+ 内容区;下钻箭头用 Icon。手机:48px 顶栏 + 抽屉。点击导航后 150ms 起出现顶边进度条。「合同」分区按小节分组(NavPanel.groups)。"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <Switch checked={slow} onChange={setSlow} label="模拟慢网络(1.2 秒)" data-test-id="shell-slow-toggle" />
          <Switch checked={busy} onChange={setBusy} label="宿主忙碌(busy)" data-test-id="shell-busy-toggle" />
          <Switch checked={twoRows} onChange={setTwoRows} label="侧栏页脚两行(sidebarFooterRows)" data-test-id="shell-footer-rows-toggle" />
          <span className="text-caption text-ink-faint" data-test-id="shell-prefetched">
            最近预取(onPrefetch):{prefetched ?? "无"}
          </span>
        </div>
        <div className="h-[32rem] min-w-0 overflow-hidden border border-hairline [&>div]:h-full" data-test-id="shell-frame">
          <NavIntentProvider onIntent={navigate} onPrefetch={setPrefetched}>
            <AppShell
              testId="shell"
              brand={<BrandMark />}
              renderActions={(placement) =>
                twoRows && placement === "sidebar" ? (
                  <div className="flex flex-col">
                    <ShellActions />
                    <p className="flex h-10 items-center px-2 text-caption text-ink-soft">演示身份:销售经理</p>
                  </div>
                ) : (
                  <ShellActions />
                )
              }
              sidebarFooterRows={twoRows ? 2 : 1}
              nav={{
                model,
                openPanelId,
                onOpenPanel: openPanel,
                onBack: () => setOpenPanelId(null),
                renderLink: renderMemoryLink,
                pathKey: router.pathname,
              }}
              labels={SHELL_LABELS}
              pending={nav.pending}
              busy={busy}
              footer={<p className="text-caption text-ink-faint">© 2026 示例公司</p>}
              drawerFooter={<p className="px-4 text-caption text-ink-faint">© 2026 示例公司</p>}
            >
              <ShellContent title={pageTitleOf(router.pathname)} />
            </AppShell>
          </NavIntentProvider>
        </div>
      </div>
    </Demo>
  );
}

function ProgressDemo() {
  const [pending, setPending] = useState(false);
  return (
    <Demo title="NavigationProgress" description="内容列顶边 2px 细轨:pending 150ms 后才显形,落地时补满淡出;减少动态效果时只显示 / 隐藏。">
      <div className="flex flex-col gap-3">
        <Switch checked={pending} onChange={setPending} label="pending" data-test-id="progress-toggle" />
        <div className="relative h-24 overflow-hidden border border-hairline bg-paper-deep">
          <NavigationProgress pending={pending} label="页面加载中" testId="parts-progress" />
        </div>
      </div>
    </Demo>
  );
}

function PartsDemo() {
  const model = useMemo(() => buildNavModel("/contracts"), []);
  return (
    <Demo title="组成部件" description="AppShell 内部即由这些部件拼成;宿主自建框架时可以单独使用。">
      <StateGrid columns={2}>
        <Variant label="Topbar(品牌 + 动作)">
          <div className="border border-hairline">
            <Topbar brand={<BrandMark />} actions={<ShellActions />} testId="parts-topbar" />
          </div>
        </Variant>
        <Variant label="MobileNav(bar,仅视口 < 768px 显示)">
          <div className="border border-hairline">
            <MobileNav model={model} renderLink={renderMemoryLink} labels={SHELL_LABELS} title="合同列表" testId="parts-mobile-nav" />
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function ShellPage() {
  return (
    <div data-gallery-page="shell" className="flex flex-col gap-8">
      <AppShellDemo />
      <ProgressDemo />
      <PartsDemo />
    </div>
  );
}
