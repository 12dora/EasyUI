// @vitest-environment happy-dom
/**
 * 用户风险:Next 适配一坏,列表页的搜索 / 筛选 / 排序不再镜像进地址栏(深链、前进后退还原不出同一屏),
 * 库内链接丢掉 `data-test-id`、受阻 / 加载态的 aria,或宿主关不掉密集列表的逐行预取;
 * 需要整页加载的入口(目标页 CSP 不同)被软导航带进去,页面功能失效。
 *
 * next/link、next/navigation 用替身:只验适配层的接线,查询状态本身由 table 的行为测试覆盖。
 */
import { act, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider, RouterLink, useEasyRouter, type EasyRouter, type ResolvedEasyRouter } from "../router/router";
import type { TableQuery, TableQueryConfig } from "../table/table-query";
import { useTableQueryWith } from "../table/use-table-query";

const PATHNAME = "/zh-CN/app/examples/table";
let currentSearch = "";
/** `usePathname()` 的调用次数:Provider / 适配器本身不得读它(带 Cache Components 时会在页面的 Suspense 之外挂起)。 */
let pathnameReads = 0;
const calls: Array<[string, string, { scroll?: boolean }]> = [];
const linkProps: Array<Record<string, unknown>> = [];

vi.mock("next/navigation", () => ({
  usePathname: () => {
    pathnameReads += 1;
    return PATHNAME;
  },
  useSearchParams: () => new URLSearchParams(currentSearch),
  useRouter: () => ROUTER,
}));
// 替身 Next Link:记下收到的属性,落成 <a>(不透传 className,便于区分原生 <a>)。
vi.mock("next/link", () => ({
  default: (props: { href: string; children?: ReactNode } & Record<string, unknown>) => {
    linkProps.push(props);
    const { href, children } = props;
    return (
      <a href={href} data-test-id={props["data-test-id"] as string} aria-disabled={props["aria-disabled"] as boolean} aria-busy={props["aria-busy"] as boolean} data-next-link="true">
        {children}
      </a>
    );
  },
}));

const ROUTER = {
  push: (href: string, options: { scroll?: boolean }) => calls.push(["push", href, options]),
  replace: (href: string, options: { scroll?: boolean }) => calls.push(["replace", href, options]),
};

const { useNextEasyRouter } = await import("./next-router");
const { NextEasyUIProvider } = await import("./next-provider");

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CONFIG: TableQueryConfig = {
  keys: ["q", "status"],
  sortKeys: ["name", "updatedAt"],
  filterOptions: { status: ["active", "paused", "archived"] },
  defaults: { sort: { key: "updatedAt", order: "desc" } },
};

const RULES_PREFIX = "/zh-CN/app/rules";
/** 从别处进规则中心才整页加载;已在规则中心内仍走软导航。 */
const fullLoadIntoRules = (from: string, to: string) => to.startsWith(RULES_PREFIX) && !from.startsWith(RULES_PREFIX);

let table: TableQuery | null = null;
let router: ResolvedEasyRouter | null = null;
let host: HTMLDivElement | null = null;
let root: ReturnType<typeof createRoot> | null = null;

function Probe({ children }: { children?: ReactNode }) {
  const value = useTableQueryWith(CONFIG);
  const resolved = useEasyRouter();
  useEffect(() => {
    table = value;
    router = resolved;
  });
  return (
    <>
      <RouterLink href="/zh-CN/app" testId="probe-link">home</RouterLink>
      {children}
    </>
  );
}

function Harness({ options, children }: { options?: Parameters<typeof useNextEasyRouter>[0]; children?: ReactNode }) {
  const nextRouter: EasyRouter = useNextEasyRouter(options);
  return <EasyRouterProvider router={nextRouter}><Probe>{children}</Probe></EasyRouterProvider>;
}

async function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}

function propsOf(testId: string): Record<string, unknown> | undefined {
  return linkProps.filter((props) => props["data-test-id"] === testId).at(-1);
}

beforeEach(() => {
  currentSearch = "";
  pathnameReads = 0;
  calls.length = 0;
  linkProps.length = 0;
  table = null;
  router = null;
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.restoreAllMocks();
});

describe("useNextEasyRouter 基本接线", () => {
  it("库内链接渲染成 Next Link,testId 落到 data-test-id", async () => {
    await mount(<Harness />);
    const link = host!.querySelector('[data-test-id="probe-link"]');
    expect(link?.getAttribute("href")).toBe("/zh-CN/app");
    expect(link?.getAttribute("data-next-link")).toBe("true");
  });

  it("navigate 区分 push / replace,并带上 scroll", async () => {
    await mount(<Harness />);
    act(() => router!.navigate("/a"));
    act(() => router!.navigate("/b", { replace: true, scroll: false }));
    expect(calls).toEqual([["push", "/a", { scroll: undefined }], ["replace", "/b", { scroll: false }]]);
  });

  it("省略 history 的表格查询读地址栏", async () => {
    currentSearch = "q=alpha&status=paused&sort=name:asc&page=2";
    await mount(<Harness />);
    expect(router!.useLocation).toBeTypeOf("function");
    expect(table?.query.q).toBe("alpha");
    expect(table?.query.filters.status).toEqual(["paused"]);
    expect(table?.query.sort).toEqual({ key: "name", order: "asc" });
    expect(table?.query.page).toBe(2);
  });

  it("表头操作以 replace、不滚动写回地址栏,保留无关参数", async () => {
    currentSearch = "tab=overview";
    await mount(<Harness />);
    await act(async () => table?.setSearch("q", "beta"));
    expect(calls).toEqual([["replace", `${PATHNAME}?tab=overview&q=beta`, { scroll: false }]]);
  });
});

describe("预取缺省", () => {
  it("不给 prefetch 选项、链接也不传时,不向 Next Link 传 prefetch(沿用 Next 缺省)", async () => {
    await mount(<Harness />);
    expect(propsOf("probe-link")).not.toHaveProperty("prefetch");
    expect(propsOf("probe-link")).not.toHaveProperty("replace");
    expect(propsOf("probe-link")).not.toHaveProperty("scroll");
  });

  it("prefetch: false 作为未传值链接的缺省", async () => {
    await mount(<Harness options={{ prefetch: false }} />);
    expect(propsOf("probe-link")?.prefetch).toBe(false);
  });

  it("链接显式传的 prefetch 优先于缺省", async () => {
    await mount(
      <Harness options={{ prefetch: false }}>
        <RouterLink href="/zh-CN/app/nav" testId="nav-link" prefetch>nav</RouterLink>
      </Harness>,
    );
    expect(propsOf("nav-link")?.prefetch).toBe(true);
  });
});

describe("行为字段与 aria 透传", () => {
  it("replace / scroll / target / rel 与 aria-disabled / aria-busy 原样交给 Next Link", async () => {
    await mount(
      <Harness>
        <RouterLink href="/zh-CN/app/x" testId="busy-link" replace scroll={false} target="_self" rel="nofollow" aria-disabled aria-busy>
          x
        </RouterLink>
      </Harness>,
    );
    expect(propsOf("busy-link")).toMatchObject({ replace: true, scroll: false, target: "_self", rel: "nofollow" });
    const link = host!.querySelector('[data-test-id="busy-link"]');
    expect(link?.getAttribute("aria-disabled")).toBe("true");
    expect(link?.getAttribute("aria-busy")).toBe("true");
  });

  it("replace / scroll={false} 写成 data-nav-*(Next Link 与整页加载的原生 <a> 都写);没给时不写", async () => {
    await mount(
      <Harness options={{ fullLoad: fullLoadIntoRules }}>
        <RouterLink href="/zh-CN/app/x" testId="soft-link" replace scroll={false}>
          x
        </RouterLink>
        <RouterLink href="/zh-CN/app/rules/rv-1" testId="hard-link" replace scroll={false}>
          rules
        </RouterLink>
      </Harness>,
    );
    // 替身 Next Link 只落部分属性:看它收到的属性(真 next/link 把 data-* 原样写到 <a>)。
    expect(propsOf("soft-link")).toMatchObject({ "data-nav-replace": "", "data-nav-scroll": "false" });
    const hard = host!.querySelector('[data-test-id="hard-link"]');
    expect(hard?.getAttribute("data-nav-replace")).toBe("");
    expect(hard?.getAttribute("data-nav-scroll")).toBe("false");
    const plain = propsOf("probe-link");
    expect(plain && "data-nav-replace" in plain).toBe(false);
    expect(plain && "data-nav-scroll" in plain).toBe(false);
  });
});

describe("整页加载规则 fullLoad", () => {
  const children = (
    <RouterLink href="/zh-CN/app/rules/rv-1" testId="rules-link" className="rules-link" aria-disabled>
      rules
    </RouterLink>
  );

  it("命中规则的链接落成原生 <a>(保留全部属性),其余仍走 Next Link", async () => {
    await mount(<Harness options={{ fullLoad: fullLoadIntoRules }}>{children}</Harness>);
    const rules = host!.querySelector('[data-test-id="rules-link"]');
    expect(rules?.getAttribute("href")).toBe("/zh-CN/app/rules/rv-1");
    expect(rules?.getAttribute("data-next-link")).toBeNull();
    expect(rules?.getAttribute("class")).toBe("rules-link");
    expect(rules?.getAttribute("aria-disabled")).toBe("true");
    expect(host!.querySelector('[data-test-id="probe-link"]')?.getAttribute("data-next-link")).toBe("true");
  });

  it("命中规则的原生 <a> 是忠实的锚点:宿主额外给的 data-* / aria-* 照样落到 DOM", async () => {
    const extra = { "data-track": "rules", "aria-describedby": "rules-hint" } as Record<string, string>;
    await mount(
      <Harness options={{ fullLoad: fullLoadIntoRules }}>
        <RouterLink href="/zh-CN/app/rules/rv-1" testId="hard-extra" {...extra}>
          rules
        </RouterLink>
      </Harness>,
    );
    const link = host!.querySelector('[data-test-id="hard-extra"]');
    expect(link?.getAttribute("data-track")).toBe("rules");
    expect(link?.getAttribute("aria-describedby")).toBe("rules-hint");
    expect(link?.hasAttribute("testId")).toBe(false);
  });

  it("命中规则的 replace 链接:普通点击 location.replace(与守卫重新跳转、软导航一致),不加历史记录", async () => {
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => undefined);
    await mount(
      <Harness options={{ fullLoad: fullLoadIntoRules }}>
        <RouterLink href="/zh-CN/app/rules/rv-1" testId="hard-replace" replace>
          rules
        </RouterLink>
      </Harness>,
    );
    const link = host!.querySelector('[data-test-id="hard-replace"]') as HTMLAnchorElement;
    await act(async () => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(replace).toHaveBeenCalledWith("/zh-CN/app/rules/rv-1");
    expect(calls).toEqual([]);
  });

  it("命中规则的 navigate 用 location.assign / replace,其余仍走 Next 路由", async () => {
    window.history.replaceState(null, "", PATHNAME);
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => undefined);
    await mount(<Harness options={{ fullLoad: fullLoadIntoRules }} />);
    act(() => router!.navigate("/zh-CN/app/rules/rv-1"));
    act(() => router!.navigate("/zh-CN/app/rules/rv-2", { replace: true }));
    act(() => router!.navigate("/zh-CN/app/other"));
    expect(assign).toHaveBeenCalledWith("/zh-CN/app/rules/rv-1");
    expect(replace).toHaveBeenCalledWith("/zh-CN/app/rules/rv-2");
    expect(calls).toEqual([["push", "/zh-CN/app/other", { scroll: undefined }]]);
  });

  it("basePath 部署:navigate 交给规则的当前路径去掉 basePath(与链接同一口径);区内跳转不整页加载,跨区整页加载到带前缀的地址", async () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => undefined);
    await mount(<Harness options={{ fullLoad: fullLoadIntoRules, basePath: "/portal" }} />);
    window.history.replaceState(null, "", `/portal${RULES_PREFIX}/rv-1`);
    act(() => router!.navigate(`${RULES_PREFIX}/rv-2`));
    expect(assign).not.toHaveBeenCalled();
    expect(calls).toEqual([["push", `${RULES_PREFIX}/rv-2`, { scroll: undefined }]]);
    window.history.replaceState(null, "", "/portal/zh-CN/app/other");
    act(() => router!.navigate(`${RULES_PREFIX}/rv-3`));
    act(() => router!.navigate(`${RULES_PREFIX}/rv-4`, { replace: true }));
    expect(assign).toHaveBeenCalledWith(`/portal${RULES_PREFIX}/rv-3`);
    expect(replace).toHaveBeenCalledWith(`/portal${RULES_PREFIX}/rv-4`);
    expect(calls).toHaveLength(1);
  });

  it("basePath 部署:命中规则的链接落成原生 <a>,href 带上 basePath", async () => {
    await mount(
      <Harness options={{ fullLoad: fullLoadIntoRules, basePath: "/portal" }}>
        <RouterLink href={`${RULES_PREFIX}/rv-1`} testId="rules-link">规则</RouterLink>
      </Harness>,
    );
    const link = host!.querySelector<HTMLAnchorElement>("[data-test-id='rules-link']")!;
    expect(link.hasAttribute("data-next-link")).toBe(false);
    expect(link.getAttribute("href")).toBe(`/portal${RULES_PREFIX}/rv-1`);
  });
});

describe("NextEasyUIProvider 不提前读路径", () => {
  it("Provider 与适配器(含 shallowQuery / basePath)渲染时不调用 usePathname;只有用到路径的链接才读", async () => {
    await mount(
      <NextEasyUIProvider locale="zh-CN" shallowQuery basePath="/portal">
        <span>内容</span>
      </NextEasyUIProvider>,
    );
    expect(pathnameReads).toBe(0);
  });
});

describe("NextEasyUIProvider", () => {
  it("挂上 Next 路由与库内 Toaster", async () => {
    await mount(
      <NextEasyUIProvider locale="zh-CN" prefetch={false}>
        <RouterLink href="/zh-CN/app/y" testId="provider-link">y</RouterLink>
      </NextEasyUIProvider>,
    );
    expect(host!.querySelector('[data-test-id="provider-link"]')?.getAttribute("data-next-link")).toBe("true");
    expect(propsOf("provider-link")?.prefetch).toBe(false);
    expect(document.querySelector("[data-toaster]")).not.toBeNull();
  });
});

describe("浅跳转 shallowQuery", () => {
  /** 任何目标都要整页加载(验证 fullLoad 优先于浅跳转);模块级,引用稳定。 */
  const fullLoadAll = () => true;

  function spyHistory() {
    window.history.replaceState(null, "", `${PATHNAME}?book=a`);
    const replaceState = vi.spyOn(window.history, "replaceState");
    const pushState = vi.spyOn(window.history, "pushState");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    return { replaceState, pushState, scrollTo };
  }

  it("同路径只改查询串:replace / push 走原生 History,不经 Next 路由、不滚动", async () => {
    const { replaceState, pushState, scrollTo } = spyHistory();
    await mount(<Harness options={{ shallowQuery: true }} />);
    act(() => router!.navigate(`${PATHNAME}?book=b`, { replace: true, scroll: false }));
    act(() => router!.navigate("?book=c"));
    act(() => router!.navigate("#lines", { replace: true }));
    expect(replaceState).toHaveBeenCalledWith(null, "", `${PATHNAME}?book=b`);
    expect(pushState).toHaveBeenCalledWith(null, "", `${PATHNAME}?book=c`);
    expect(replaceState).toHaveBeenLastCalledWith(null, "", `${PATHNAME}?book=c#lines`);
    expect(calls).toEqual([]);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("换路径或跨源仍走 Next 路由", async () => {
    const { replaceState, pushState } = spyHistory();
    await mount(<Harness options={{ shallowQuery: true }} />);
    act(() => router!.navigate("/zh-CN/app/other?book=b", { replace: true }));
    act(() => router!.navigate("https://other.example.com/zh-CN/app/examples/table?book=b"));
    expect(replaceState).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
    expect(calls).toEqual([
      ["replace", "/zh-CN/app/other?book=b", { scroll: undefined }],
      ["push", "https://other.example.com/zh-CN/app/examples/table?book=b", { scroll: undefined }],
    ]);
  });

  it("缺省关闭:同路径查询串仍是 Next 的 router.replace", async () => {
    const { replaceState } = spyHistory();
    await mount(<Harness />);
    act(() => router!.navigate(`${PATHNAME}?book=b`, { replace: true, scroll: false }));
    expect(replaceState).not.toHaveBeenCalled();
    expect(calls).toEqual([["replace", `${PATHNAME}?book=b`, { scroll: false }]]);
  });

  it("命中 fullLoad 时整页加载优先", async () => {
    const { pushState } = spyHistory();
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    await mount(<Harness options={{ shallowQuery: true, fullLoad: fullLoadAll }} />);
    act(() => router!.navigate("?book=b"));
    expect(assign).toHaveBeenCalledWith("?book=b");
    expect(pushState).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("地址完全不变时不走浅跳转(不多压一条历史),交给 Next", async () => {
    const { replaceState, pushState } = spyHistory();
    await mount(<Harness options={{ shallowQuery: true }} />);
    act(() => router!.navigate(`${PATHNAME}?book=a`));
    act(() => router!.navigate("?book=a", { replace: true }));
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
    expect(calls).toEqual([
      ["push", `${PATHNAME}?book=a`, { scroll: undefined }],
      ["replace", "?book=a", { scroll: undefined }],
    ]);
  });

  it("basePath + 语言段:应用内地址补上 basePath 后比较,浅跳转写入带前缀的地址;没传 basePath 时退回 Next", async () => {
    window.history.replaceState(null, "", `/portal${PATHNAME}?book=a`);
    const replaceState = vi.spyOn(window.history, "replaceState");
    await mount(<Harness options={{ shallowQuery: true, basePath: "/portal" }} />);
    act(() => router!.navigate(`${PATHNAME}?book=b`, { replace: true }));
    expect(replaceState).toHaveBeenCalledWith(null, "", `/portal${PATHNAME}?book=b`);
    expect(calls).toEqual([]);
    act(() => router!.navigate("/zh-CN/app/other?book=b", { replace: true }));
    expect(calls).toEqual([["replace", "/zh-CN/app/other?book=b", { scroll: undefined }]]);
  });

  it("没传 basePath 的 basePath 部署:应用内地址对不上当前页面,交给 Next(正确但不浅)", async () => {
    window.history.replaceState(null, "", `/portal${PATHNAME}?book=a`);
    const replaceState = vi.spyOn(window.history, "replaceState");
    await mount(<Harness options={{ shallowQuery: true }} />);
    act(() => router!.navigate(`${PATHNAME}?book=b`, { replace: true }));
    expect(replaceState).not.toHaveBeenCalled();
    expect(calls).toEqual([["replace", `${PATHNAME}?book=b`, { scroll: undefined }]]);
  });

  it("basePath 根页面:`/?book=b` 与当前 `/portal` 是同一页面,写入沿用当前写法(不加末尾斜杠)", async () => {
    window.history.replaceState(null, "", "/portal?book=a");
    const replaceState = vi.spyOn(window.history, "replaceState");
    await mount(<Harness options={{ shallowQuery: true, basePath: "/portal" }} />);
    act(() => router!.navigate("/?book=b", { replace: true }));
    expect(replaceState).toHaveBeenCalledWith(null, "", "/portal?book=b");
    expect(calls).toEqual([]);
  });

  it("子组件挂载副作用里的跳转(App Router 尚未接管 History)走 Next 路由;挂载完成后才浅跳转", async () => {
    const { replaceState } = spyHistory();
    function WriteOnMount() {
      const resolved = useEasyRouter();
      useEffect(() => {
        resolved.navigate("?book=mount", { replace: true });
      }, [resolved]);
      return null;
    }
    await mount(
      <Harness options={{ shallowQuery: true }}>
        <WriteOnMount />
      </Harness>,
    );
    expect(calls).toEqual([["replace", "?book=mount", { scroll: undefined }]]);
    expect(replaceState).not.toHaveBeenCalled();
    act(() => router!.navigate("?book=later", { replace: true }));
    expect(replaceState).toHaveBeenCalledWith(null, "", `${PATHNAME}?book=later`);
  });

  it("NextEasyUIProvider shallowQuery 透传给适配器", async () => {
    const { replaceState } = spyHistory();
    await mount(
      <NextEasyUIProvider locale="zh-CN" shallowQuery>
        <Probe />
      </NextEasyUIProvider>,
    );
    act(() => router!.navigate("?book=d", { replace: true }));
    expect(replaceState).toHaveBeenCalledWith(null, "", `${PATHNAME}?book=d`);
    expect(calls).toEqual([]);
  });
});
