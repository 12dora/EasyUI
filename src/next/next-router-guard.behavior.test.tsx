// @vitest-environment happy-dom
/**
 * 用户风险:Next 部署在 `basePath`(如 `/portal`)下,有未保存改动时点站内链接、确认「离开」后,
 * 跳转目标多一层或少一层前缀(`/portal/portal/…`、`/app/x` 都是 404),整页加载规则认不出目标。
 * 守卫交出浏览器本会打开的绝对地址,适配器原样跳转(去掉 `basePath` 的应用内地址只用于整页规则判断与导航意图),
 * 没有适配器时浏览器直接打开它。意图按应用内地址记:只改查询串的跳转不会让外壳一直停在「导航中」。
 *
 * next/link、next/navigation 用替身:替身 Link 像真的 next/link 一样把 `basePath` 补进渲染出的 href。
 */
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion } from "../enterprise/behavior-test-utils";
import { UnsavedChangesProvider, useUnsavedChanges } from "../primitives/unsaved-changes";
import { EasyRouterProvider, RouterLink, type EasyRouter } from "../router/router";
import { useNavIntent } from "../shell/nav-intent";
import { NavIntentProvider } from "../shell/nav-intent-context";

const BASE = "/portal";
const calls: Array<[string, string]> = [];

vi.mock("next/navigation", () => ({
  usePathname: () => "/zh-CN/app/other",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({
    push: (href: string) => calls.push(["push", href]),
    replace: (href: string) => calls.push(["replace", href]),
    prefetch: () => undefined,
  }),
}));
vi.mock("next/link", () => ({
  default: (props: { href: string; children?: ReactNode } & Record<string, unknown>) => (
    <a href={`${BASE}${props.href}`} data-test-id={props["data-test-id"] as string}>
      {props.children}
    </a>
  ),
}));

const { useNextEasyRouter } = await import("./next-router");
const { NextNavLink } = await import("./next-nav-link");

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const RULES = "/zh-CN/app/rules";
const intoRules = (from: string, to: string) => to.startsWith(RULES) && !from.startsWith(RULES);

let host: HTMLDivElement | null = null;
let root: ReturnType<typeof createRoot> | null = null;
const stopNative = (event: Event) => event.preventDefault();

function DirtyPage() {
  useUnsavedChanges(true);
  return (
    <>
      <RouterLink href="/zh-CN/app/x" testId="soft">x</RouterLink>
      <RouterLink href={`${RULES}/rv-1`} testId="hard">rules</RouterLink>
      {/* 宿主手写的原生链接,带一个无关的 data-* 属性:跳转只认它真正的 href。 */}
      <a href={`${BASE}/zh-CN/app/safe`} data-nav-href="/zh-CN/app/elsewhere" data-test-id="plain">
        safe
      </a>
      <a href="?tab=log" data-test-id="query">
        log
      </a>
    </>
  );
}

let adapter: EasyRouter | null = null;
/** 外壳的导航中状态(意图未落地)。 */
let pending = false;

/** 与 Next 的 `usePathname()` 替身同一口径(不带 basePath)。 */
const PATHNAME = "/zh-CN/app/other";

function Harness({ fullLoad, basePath = BASE }: { fullLoad?: (from: string, to: string) => boolean; basePath?: string }) {
  const router: EasyRouter = useNextEasyRouter({ basePath, fullLoad });
  adapter = router;
  const nav = useNavIntent(PATHNAME, { timeoutMs: 0 });
  pending = nav.pending;
  return (
    <NavIntentProvider onIntent={nav.onIntent}>
      <EasyRouterProvider router={router}>
        <UnsavedChangesProvider testId="leave" historyGuard={false}>
          <DirtyPage />
        </UnsavedChangesProvider>
      </EasyRouterProvider>
    </NavIntentProvider>
  );
}

async function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}

const byTestId = (testId: string) => document.querySelector<HTMLElement>(`[data-test-id="${testId}"]`)!;

/** 普通左键点击(可取消:守卫的 `preventDefault()` 生效),再在确认框里选「离开」。 */
async function clickAndLeave(testId: string) {
  await act(async () => {
    byTestId(testId).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
  await act(async () => {
    byTestId("leave-leave").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

beforeEach(() => {
  installReducedMotion(true);
  calls.length = 0;
  window.history.replaceState(null, "", `${BASE}/zh-CN/app/other`);
  document.addEventListener("click", stopNative);
});

afterEach(async () => {
  document.removeEventListener("click", stopNative);
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.restoreAllMocks();
});

const abs = (path: string) => `${window.location.origin}${path}`;

describe("basePath 下经未保存守卫确认离开", () => {
  it("没有整页加载规则:浏览器地址原样交给 Next 路由(不再补第二次前缀)", async () => {
    await mount(<Harness />);
    expect(byTestId("soft").getAttribute("href")).toBe(`${BASE}/zh-CN/app/x`);
    await clickAndLeave("soft");
    expect(calls).toEqual([["push", abs(`${BASE}/zh-CN/app/x`)]]);
  });

  it("命中整页加载规则:规则按应用内地址认出目标,整页打开原地址(只带一次前缀)", async () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    await mount(<Harness fullLoad={intoRules} />);
    await clickAndLeave("hard");
    expect(assign).toHaveBeenCalledWith(abs(`${BASE}${RULES}/rv-1`));
    expect(calls).toEqual([]);
  });

  it("宿主手写的原生链接:跳转只认解析后的 href,无关的 data-* 属性不改变目的地", async () => {
    await mount(<Harness />);
    await clickAndLeave("plain");
    expect(calls).toEqual([["push", abs(`${BASE}/zh-CN/app/safe`)]]);
  });

  it("只改查询串的链接:意图按应用内地址记,与当前路径相同,外壳不停在导航中", async () => {
    await mount(<Harness />);
    await clickAndLeave("query");
    expect(calls).toEqual([["push", abs(`${BASE}${PATHNAME}?tab=log`)]]);
    expect(pending).toBe(false);
  });

  it("没挂路由 Provider 的 NextNavLink(渲染出带前缀的 href):确认后浏览器整页打开带前缀的地址", async () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    function FallbackPage() {
      useUnsavedChanges(true);
      return (
        <NextNavLink href="/app/x" testId="fallback">
          x
        </NextNavLink>
      );
    }
    await mount(
      <UnsavedChangesProvider testId="leave" historyGuard={false}>
        <FallbackPage />
      </UnsavedChangesProvider>,
    );
    await clickAndLeave("fallback");
    expect(assign).toHaveBeenCalledWith(abs(`${BASE}/app/x`));
    expect(calls).toEqual([]);
  });
});

describe("navigate 收到同源绝对地址(浏览器地址)", () => {
  it("原样交给 Next 路由;`/portal-x` 不在本应用之下,整页打开原地址", async () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    await mount(<Harness />);
    act(() => adapter!.navigate(abs(`${BASE}/zh-CN/app/x?tab=log#top`)));
    expect(calls).toEqual([["push", abs(`${BASE}/zh-CN/app/x?tab=log#top`)]]);
    act(() => adapter!.navigate(abs("/portal-x/zh-CN/app/x")));
    expect(assign).toHaveBeenCalledWith(abs("/portal-x/zh-CN/app/x"));
    expect(calls).toHaveLength(1);
  });

  it("去掉前缀后像协议相对地址(`/portal//files.example`):命中规则也整页打开原地址,不会跳到别的站点", async () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    await mount(<Harness fullLoad={() => true} />);
    act(() => adapter!.navigate(abs(`${BASE}//files.example/x`)));
    expect(assign).toHaveBeenCalledWith(abs(`${BASE}//files.example/x`));
  });

  it("没传 basePath 选项(Next 配了 basePath):绝对地址原样交给 Next,不再补一次前缀", async () => {
    await mount(<Harness basePath="" fullLoad={intoRules} />);
    act(() => adapter!.navigate(abs(`${BASE}/zh-CN/app/x`)));
    expect(calls).toEqual([["push", abs(`${BASE}/zh-CN/app/x`)]]);
  });

  it("toAppPath:浏览器地址去掉 basePath(按路径段),保留查询串与锚点", async () => {
    await mount(<Harness />);
    expect(adapter!.toAppPath?.(new URL(abs(`${BASE}/zh-CN/app/x?a=1#h`)))).toBe("/zh-CN/app/x?a=1#h");
    expect(adapter!.toAppPath?.(new URL(abs("/portal-x/y")))).toBe("/portal-x/y");
  });
});
