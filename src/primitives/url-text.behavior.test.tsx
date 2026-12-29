// @vitest-environment happy-dom
/**
 * 用户风险:长回调地址被截掉最后一段、或撑出容器;为了显示短一点改了真实地址;
 * 读屏读到的是被隐去协议的半截地址。核对:拆分逐字还原原值、`base` 同源只显示路径、`https://` 缺省隐去而 `http://` 保留、
 * 认不出的串整串末尾省略;只在真被截断时可聚焦 + 全文浮层;读屏文本始终是完整原值;复制按钮复制原值。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { ControlSize } from "../control-size";
import { CONTROL_FONT_CLASS } from "./control-font";
import { UrlInput, urlInputStyle } from "./url-input";
import { UrlText } from "./url-text";
import { isHttpUrl, maskUserinfo, splitUrl } from "./url-text-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HANDOVER = "https://app-a.example.com/api/v1/easyauth/lifecycle/handover";
let view: MountedView | null = null;
const restores: Array<() => void> = [];

function fakeSize(sizes: { scrollWidth: number; clientWidth: number }) {
  for (const [key, value] of Object.entries(sizes)) {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
    restores.push(() => {
      if (original) Object.defineProperty(HTMLElement.prototype, key, original);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    });
  }
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  while (restores.length) restores.pop()?.();
});

describe("splitUrl", () => {
  it("拆成来源 / 中段 / 最后一段 / 查询,拼回去就是原值(只隐去 https://)", () => {
    const parts = splitUrl("https://APP-A.example.com:8443/api/v1/hooks/Events?x=%20a#top");
    expect(parts).toMatchObject({ kind: "absolute", origin: "APP-A.example.com:8443", head: "/api/v1/hooks", tail: "/Events", query: "?x=%20a#top" });
    expect(`https://${parts.origin}${parts.head}${parts.tail}${parts.query}`).toBe("https://APP-A.example.com:8443/api/v1/hooks/Events?x=%20a#top");
    expect(splitUrl("http://intra.example.com/a").origin).toBe("http://intra.example.com");
    expect(splitUrl(HANDOVER, { scheme: "always" }).origin).toBe("https://app-a.example.com");
    expect(splitUrl("https://example.com/docs/guide/").tail).toBe("/guide/");
    expect(splitUrl("https://example.com")).toMatchObject({ head: "", tail: "", query: "" });
  });

  it("base 同源只留路径(不分大小写);不同源照显来源", () => {
    expect(splitUrl(HANDOVER, { base: "https://APP-A.example.com/" })).toMatchObject({ origin: "", head: "/api/v1/easyauth/lifecycle", tail: "/handover" });
    expect(splitUrl("https://app-a.example.com", { base: "https://app-a.example.com" }).tail).toBe("/");
    expect(splitUrl(HANDOVER, { base: "https://app-b.example.com" }).origin).toBe("app-a.example.com");
    expect(splitUrl(HANDOVER, { base: "http://app-a.example.com" }).origin).toBe("app-a.example.com");
  });

  it("相对路径只有路径;认不出的串(空白、其他协议、//host)整串 plain", () => {
    expect(splitUrl("/api/v1/apps/app-a/permissions?user=1")).toMatchObject({ kind: "relative", origin: "", head: "/api/v1/apps/app-a", tail: "/permissions", query: "?user=1" });
    for (const raw of ["not a url", "mailto:a@example.com", "//cdn.example.com/x", "https://", ""]) expect(splitUrl(raw).kind).toBe("plain");
    expect(isHttpUrl(" https://example.com/x ")).toBe(true);
    expect(isHttpUrl("ftp://example.com")).toBe(false);
  });

  it("首尾空白:拆分去空白后的串(与 isHttpUrl 同口径),text 保留原值;口令只在显示里遮住", () => {
    const padded = splitUrl(`  ${HANDOVER}\n`);
    expect(padded).toMatchObject({ kind: "absolute", origin: "app-a.example.com", tail: "/handover", query: "" });
    expect(padded.text).toBe(`  ${HANDOVER}\n`);
    expect(splitUrl(" /api/x ").kind).toBe("relative");
    expect(splitUrl("https://alice:s3cret@example.com/x").origin).toBe("alice:***@example.com");
    expect(maskUserinfo("https://alice:s3cret@example.com/x")).toBe("https://alice:***@example.com/x");
    expect(maskUserinfo("https://alice@example.com/x")).toBe("https://alice@example.com/x");
    expect(splitUrl("https://alice:s3cret@example.com/x", { base: "https://alice:s3cret@example.com" }).origin).toBe("");
  });
});

describe("UrlText", () => {
  it("来源淡色 + 路径分段;视觉段 aria-hidden,读屏文本是完整原值;没截断时不可聚焦、无浮层", async () => {
    view = await mount(<UrlText value={HANDOVER} testId="url" />);
    const root = byTestId(view.host, "url");
    expect(root.getAttribute("data-part")).toBe("url-text");
    expect(root.className).toContain("min-w-0");
    const part = (name: string) => root.querySelector(`[data-url-part='${name}']`)?.textContent;
    expect([part("origin"), part("head"), part("tail")]).toEqual(["app-a.example.com", "/api/v1/easyauth/lifecycle", "/handover"]);
    expect(root.querySelector("[data-url-part='origin']")?.className).toContain("text-ink-soft");
    expect(root.querySelector("[aria-hidden='true']")?.contains(root.querySelector("[data-url-part='tail']"))).toBe(true);
    expect(root.querySelector(".sr-only")?.textContent).toBe(HANDOVER);
    const value = root.querySelector("[data-part='url-text-value']");
    expect(value?.getAttribute("dir")).toBe("ltr");
    expect(value?.hasAttribute("tabindex")).toBe(false);
    expect(value?.hasAttribute("data-truncated")).toBe(false);
    expect(root.hasAttribute("data-truncated")).toBe(false);
  });

  it("中段先收、最后一段不收;中段与来源各留一个省略号宽,最后一段的上限扣掉它们(超长最后一段仍有省略号、不溢出)", async () => {
    view = await mount(<UrlText value={HANDOVER} testId="url" />);
    const style = (name: string) => view!.host.querySelector<HTMLElement>(`[data-url-part='${name}']`)?.style;
    expect(Number(style("head")?.flexShrink)).toBeGreaterThan(1000);
    expect(style("head")?.minWidth).toBe("1.25em");
    expect(style("origin")?.minWidth).toBe("1.25em");
    expect(style("tail")?.flexShrink).toBe("0");
    expect(style("tail")?.maxWidth).toBe("calc(100% - 2.5em)");
    expect(view.host.querySelector("[data-url-part='head']")?.className).toContain("text-ellipsis");
    // 很短的中段(≤ 2 字)不收,免得整段消失;只有最后一段时上限就是整行。
    await view.rerender(<UrlText value="https://example.com/a/handover" testId="url" />);
    expect(style("head")?.flexShrink).toBe("0");
    expect(style("tail")?.maxWidth).toBe("calc(100% - 2.5em)");
    await view.rerender(<UrlText value="/handover" testId="url" />);
    expect(style("tail")?.maxWidth).toBe("100%");
  });

  it("被截断时可聚焦(role=group,名字 = 完整原值),聚焦出全文浮层", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 100 });
    view = await mount(<UrlText value={HANDOVER} testId="url" />);
    const value = byTestId(view.host, "url").querySelector<HTMLElement>("[data-part='url-text-value']");
    expect(value?.getAttribute("tabindex")).toBe("0");
    expect(value?.getAttribute("role")).toBe("group");
    // 名字取隐藏的全文(只读一遍),根节点同样标 data-truncated(宿主按根选)。
    const named = document.getElementById(value?.getAttribute("aria-labelledby") ?? "");
    expect(named?.className).toBe("sr-only");
    expect(named?.textContent).toBe(HANDOVER);
    expect(value?.hasAttribute("aria-label")).toBe(false);
    expect(byTestId(view.host, "url").getAttribute("data-truncated")).toBe("true");
    await act(async () => value?.focus());
    expect(byTestId(document.body, "url-tooltip").textContent).toBe(HANDOVER);
  });

  it("plain:整串一个段;copyable 给复制按钮;空值不出复制按钮", async () => {
    view = await mount(<UrlText value="请填写回调地址" copyable testId="url" />);
    expect(byTestId(view.host, "url").getAttribute("data-url-kind")).toBe("plain");
    expect(view.host.querySelector("[data-url-part='plain']")?.textContent).toBe("请填写回调地址");
    expect(byTestId(view.host, "url-copy").getAttribute("data-part")).toBe("copy-button");
    await view.rerender(<UrlText value="" copyable testId="url" />);
    expect(view.host.querySelector("[data-test-id='url-copy']")).toBeNull();
  });
});

describe("UrlInput(企业界面的原生版,同 UrlField 行为)", () => {
  it("未聚焦显示叠层、聚焦显示原串;onChange 收字符串;actions 在下方一行", async () => {
    const seen: string[] = [];
    view = await mount(<UrlInput id="u" value={HANDOVER} testId="u" onChange={(next) => seen.push(next)} actions={<button type="button">发现</button>} />);
    const input = byTestId(view.host, "u") as HTMLInputElement;
    const root = view.host.querySelector("[data-part='url-field']");
    expect(root?.getAttribute("data-state")).toBe("display");
    expect(input.type).toBe("text");
    expect(input.inputMode).toBe("url");
    expect(input.title).toBe(HANDOVER);
    expect(input.style.color).toBe("transparent");
    // happy-dom 不认 -webkit-text-fill-color,直接核对样式对象(自动填充 / WebKit 禁用态也透明)。
    expect(urlInputStyle(true)).toMatchObject({ color: "transparent", WebkitTextFillColor: "transparent" });
    expect(urlInputStyle(false)).toBeUndefined();
    expect(byTestId(view.host, "u-display").querySelector("[data-url-part='tail']")?.textContent).toBe("/handover");
    expect(byTestId(view.host, "u-display").querySelector("[data-part='url-text-tooltip'], [role='group']")).toBeNull();
    expect(byTestId(view.host, "u-actions").parentElement).toBe(root);
    await act(async () => input.focus());
    expect(root?.getAttribute("data-state")).toBe("edit");
    expect(input.hasAttribute("title")).toBe(false);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, "https://x.example.com/");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(seen).toEqual(["https://x.example.com/"]);
  });
});

describe("UrlInput 状态", () => {
  it("聚焦中被禁用(不发 blur)回到显示态,再启用也不卡在编辑态;只读聚焦显示原串", async () => {
    view = await mount(<UrlInput id="u" value={HANDOVER} testId="u" />);
    const input = byTestId(view.host, "u") as HTMLInputElement;
    const state = () => view!.host.querySelector("[data-part='url-field']")?.getAttribute("data-state");
    await act(async () => input.focus());
    expect(state()).toBe("edit");
    await view.rerender(<UrlInput id="u" value={HANDOVER} testId="u" disabled />);
    expect(state()).toBe("display");
    await view.rerender(<UrlInput id="u" value={HANDOVER} testId="u" />);
    expect(state()).toBe(document.activeElement === input ? "edit" : "display");
    await view.rerender(<UrlInput id="u" value={HANDOVER} testId="u" readOnly />);
    await act(async () => input.blur());
    expect(state()).toBe("display");
    await act(async () => input.focus());
    expect(state()).toBe("edit");
  });
});

/** 字号 / 行高 / 字体族相关的类(含变体前缀)。 */
const fontTokens = (className: string) => className.split(/\s+/).filter((token) => /^(?:[a-z-]+:)*(?:text-(?:micro|caption|body|body-plus|label|prose)|font-(?:sans|mono|display)|leading-\S+|tracking-\S+)$/.test(token)).sort();

describe("UrlInput 显示态叠层与输入框同字号(0.72.1)", () => {
  it("各尺寸档 × 默认 / 禁用 / 只读:叠层的字号类 = 输入框的字号类,不再继承外层 16px", async () => {
    const sizes: ControlSize[] = ["2xs", "sm", "md", "lg"];
    for (const size of sizes) {
      for (const state of [{}, { disabled: true }, { readOnly: true }]) {
        await view?.unmount();
        view = await mount(<UrlInput id="u" value={HANDOVER} size={size} testId="u" {...state} />);
        const input = byTestId(view.host, "u");
        const overlay = byTestId(view.host, "u-display");
        expect(fontTokens(overlay.className), `${size} ${JSON.stringify(state)}`).toEqual(fontTokens(input.className));
        expect(fontTokens(overlay.className)).toEqual(CONTROL_FONT_CLASS[size].split(" ").sort());
      }
    }
  });

  it("UrlText 单独用时不带字号类:继承所在文字的字号(正文 / 表格 / 说明里各自的大小)", async () => {
    view = await mount(<UrlText value={HANDOVER} copyable testId="url" />);
    const root = byTestId(view.host, "url");
    for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("[data-part='url-text-value'], [data-url-part]"))]) {
      expect(fontTokens(el.className)).toEqual([]);
    }
  });
});
