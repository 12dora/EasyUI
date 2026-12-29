"use client";

import {
  ControlSizeProvider,
  EasyUIProvider,
  EasyRouterProvider,
  RouterLink,
  useControlSize,
  useEasyRouter,
  type ControlSize,
  type EasyRouter,
  type RouterLinkProps,
} from "@easy-enterprise/ui";
import { GuardedLink } from "@easy-enterprise/ui/permission";
import { useMemo, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 应用级 Provider 陈列页:路由注入(链接、跳转)、EasyUIProvider 组合、控件尺寸上下文。
 * 陈列站本身是 hash 路由,这里用一个「记录跳转」的演示路由代替真实跳转,点了不会离开本页。 */

const SIZES: readonly ControlSize[] = ["sm", "md", "lg"];

/** 演示路由:Link 加一个可见标记,navigate 只记录不跳转。 */
function useRecordingRouter(): { router: EasyRouter; log: readonly string[] } {
  const [log, setLog] = useState<readonly string[]>([]);
  const router = useMemo<EasyRouter>(() => {
    const record = (entry: string) => setLog((previous) => [entry, ...previous].slice(0, 5));
    function DemoLink({ href, className, testId, children, replace }: RouterLinkProps) {
      return (
        <a
          href={href}
          className={`${className ?? ""} underline decoration-dotted`.trim()}
          data-test-id={testId}
          onClick={(event) => {
            event.preventDefault();
            record(`Link → ${href}${replace ? "(replace)" : ""}`);
          }}
        >
          {children}
        </a>
      );
    }
    return { Link: DemoLink, navigate: (href, options) => record(`navigate → ${href}${options?.replace ? "(replace)" : ""}`) };
  }, []);
  return { router, log };
}

function NavigationLog({ log }: { log: readonly string[] }) {
  if (log.length === 0) return <p className="text-caption text-ink-faint">尚无跳转</p>;
  return (
    <ul className="flex flex-col gap-1 text-caption text-ink-soft" data-part="provider-log">
      {log.map((entry, index) => (
        <li key={`${index}-${entry}`}>{entry}</li>
      ))}
    </ul>
  );
}

function NavigateButton() {
  const { navigate } = useEasyRouter();
  return (
    <button type="button" className="text-body text-ink underline" onClick={() => navigate("/app/orders", { replace: true })}>
      跳转至订单页
    </button>
  );
}

function SizeReadout({ size }: { size?: ControlSize }) {
  const resolved = useControlSize(size);
  return <span className="text-body text-ink tabular-nums">{resolved}</span>;
}

function RouterDemo() {
  const { router, log } = useRecordingRouter();
  return (
    <Demo title="路由注入" description="统一接管组件内链接与编程式跳转。">
      <EasyRouterProvider router={router}>
        <StateGrid columns={3}>
          <Variant label="路由链接">
            <RouterLink href="/app/customers/1" className="text-body text-ink">
              客户详情
            </RouterLink>
          </Variant>
          <Variant label="权限链接">
            <GuardedLink href="/app/contracts" className="text-body text-ink">
              合同列表
            </GuardedLink>
          </Variant>
          <Variant label="编程跳转">
            <NavigateButton />
          </Variant>
        </StateGrid>
      </EasyRouterProvider>
      <div className="mt-3">
        <NavigationLog log={log} />
      </div>
    </Demo>
  );
}

function NativeDemo() {
  return (
    <Demo title="未注入路由">
      <RouterLink href="#/provider" className="text-body text-ink underline">
        原生链接(回到本页)
      </RouterLink>
    </Demo>
  );
}

function SizeDemo() {
  const [size, setSize] = useState<ControlSize>("sm");
  return (
    <Demo title="控件尺寸" description="统一下发控件尺寸，局部属性可覆盖。">
      <div className="mb-3 flex gap-2" role="radiogroup" aria-label="Provider 尺寸">
        {SIZES.map((item) => (
          <button
            key={item}
            type="button"
            role="radio"
            aria-checked={item === size}
            className={`h-7 rounded-[var(--radius-control,2px)] border px-3 text-caption ${item === size ? "border-ink text-ink" : "border-hairline text-ink-soft"}`}
            onClick={() => setSize(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <ControlSizeProvider size={size}>
        <StateGrid columns={3}>
          <Variant label="默认尺寸">
            <span className="text-body text-ink">md</span>
          </Variant>
          <Variant label="跟随上下文">
            <SizeReadout />
          </Variant>
          <Variant label="局部覆盖大号">
            <SizeReadout size="lg" />
          </Variant>
        </StateGrid>
      </ControlSizeProvider>
    </Demo>
  );
}

function ComposedDemo() {
  return (
    <Demo title="应用级配置" description="统一配置语言、动效档位与默认尺寸。">
      <EasyUIProvider locale="zh-CN" motionLevel="subtle" size="sm">
        <StateGrid columns={2}>
          <Variant label="继承尺寸">
            <SizeReadout />
          </Variant>
          <Variant label="默认链接">
            <RouterLink href="#/provider" className="text-body text-ink underline">
              原生链接
            </RouterLink>
          </Variant>
        </StateGrid>
      </EasyUIProvider>
    </Demo>
  );
}

export default function ProviderPage() {
  return (
    <div data-gallery-page="provider" className="flex flex-col gap-8">
      <ComposedDemo />
      <RouterDemo />
      <NativeDemo />
      <SizeDemo />
    </div>
  );
}
