// @vitest-environment happy-dom
/**
 * 用户风险:Next 版 antd 环境选错语言包(英文用户看到中文日期 / 分页),或主题属性(圆角 / token)
 * 在动态加载的一层丢掉,或切语言后另一份组件挂不上。
 *
 * next/dynamic 用替身(loader 解析后渲染),两份 provider 用带标记的替身:只验选择与属性转交。
 */
import { act, useState, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", async () => {
  const react = await import("react");
  return {
    default: (loader: () => Promise<ComponentType<Record<string, unknown>>>) => {
      function Loaded(props: Record<string, unknown>) {
        const [Component, setComponent] = react.useState<ComponentType<Record<string, unknown>> | null>(null);
        react.useEffect(() => {
          void loader().then((loaded) => setComponent(() => loaded));
        }, []);
        return Component ? <Component {...props} /> : null;
      }
      return Loaded;
    },
  };
});
vi.mock("../antd/provider-zh", () => ({
  EasyAntdProviderZh: (props: { children: ReactNode; layer?: boolean }) => (
    <div data-locale="zh" data-layer={String(props.layer)}>
      {props.children}
    </div>
  ),
}));
vi.mock("../antd/provider-en", () => ({
  EasyAntdProviderEn: (props: { children: ReactNode; layer?: boolean }) => (
    <div data-locale="en" data-layer={String(props.layer)}>
      {props.children}
    </div>
  ),
}));

const { NextEasyAntdProvider } = await import("./next-antd-provider");

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function mount(node: ReactNode) {
  await act(async () => {
    root.render(node);
  });
}

const marker = () => container.querySelector("[data-locale]");

describe("NextEasyAntdProvider", () => {
  it.each([
    ["en", "en"],
    ["en-US", "en"],
    ["EN-gb", "en"],
    ["zh-CN", "zh"],
    ["zh", "zh"],
    ["fr", "zh"],
  ])("locale %s → %s 语言包", async (locale, expected) => {
    await mount(<NextEasyAntdProvider locale={locale}>内容</NextEasyAntdProvider>);
    expect(marker()?.getAttribute("data-locale")).toBe(expected);
    expect(marker()?.textContent).toBe("内容");
  });

  it("主题属性原样转交给语言包组件", async () => {
    await mount(
      <NextEasyAntdProvider locale="en" layer={false}>
        内容
      </NextEasyAntdProvider>,
    );
    expect(marker()?.getAttribute("data-layer")).toBe("false");
  });

  it("切语言后另一份语言包能挂上", async () => {
    let setLocale: (locale: string) => void = () => undefined;
    function Host() {
      const [locale, set] = useState("zh-CN");
      setLocale = set;
      return <NextEasyAntdProvider locale={locale}>内容</NextEasyAntdProvider>;
    }
    await mount(<Host />);
    expect(marker()?.getAttribute("data-locale")).toBe("zh");
    await act(async () => setLocale("en"));
    expect(marker()?.getAttribute("data-locale")).toBe("en");
  });
});
