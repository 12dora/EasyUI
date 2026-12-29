// @vitest-environment happy-dom
/**
 * 用户风险:页脚 HTML 来自后台配置,清洗器任何一条分支放松都会变成存储型 XSS。
 * 这里逐条锁住白名单标签、链接属性和 href 判定。
 */
import { afterEach, describe, expect, it } from "vitest";

import { EnterpriseConfiguredFooter } from "./footer";
import { byTestId, mount, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function renderFooter(html: string): Promise<HTMLElement> {
  view = await mount(<EnterpriseConfiguredFooter html={html} fallback="回退页脚" />);
  return byTestId(view.host, "app-footer-html");
}

async function hrefOf(href: string): Promise<string | null> {
  const span = await renderFooter(`<a href="${href}">链接</a>`);
  return span.querySelector("a")?.getAttribute("href") ?? null;
}

describe("footer sanitizer — 标签白名单", () => {
  it("保留白名单标签与文本,丢弃 script / img / 注释", async () => {
    const span = await renderFooter("<strong>粗</strong><em>斜</em><br><script>alert(1)</script><img src=x onerror=alert(1)><!-- 注释 -->尾");
    expect(span.querySelector("strong")?.textContent).toBe("粗");
    expect(span.querySelector("em")?.textContent).toBe("斜");
    expect(span.querySelector("br")).not.toBeNull();
    expect(span.querySelector("script")).toBeNull();
    expect(span.querySelector("img")).toBeNull();
    expect(span.innerHTML).not.toContain("<!--");
    expect(span.textContent).toContain("尾");
  });

  it("非白名单父元素连同子树一起丢掉;白名单元素上的其它属性不保留", async () => {
    const span = await renderFooter('<div><strong>藏</strong></div><span class="x" onclick="alert(1)" style="color:red">留</span>');
    expect(span.textContent).toBe("留");
    const inner = span.querySelector("span") as HTMLElement;
    expect(inner.getAttributeNames()).toEqual([]);
  });

  it("嵌套白名单元素递归清洗", async () => {
    const span = await renderFooter("<span><b>a<i>b<script>x</script></i></b></span>");
    expect(span.querySelector("span b i")?.textContent).toBe("b");
    expect(span.querySelector("script")).toBeNull();
  });
});

describe("footer sanitizer — 链接属性", () => {
  it("合法 target 与 title 保留,强制补 rel", async () => {
    const span = await renderFooter('<a href="https://example.com" title="说明" target="_blank" onclick="x">链</a>');
    const a = span.querySelector("a") as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe("https://example.com");
    expect(a.getAttribute("title")).toBe("说明");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.hasAttribute("onclick")).toBe(false);
  });

  it("非法 target 丢弃,无 href / title 时不补空属性,rel 仍然写上", async () => {
    const span = await renderFooter('<a target="evil" rel="opener">链</a>');
    const a = span.querySelector("a") as HTMLAnchorElement;
    expect(a.hasAttribute("target")).toBe(false);
    expect(a.hasAttribute("href")).toBe(false);
    expect(a.hasAttribute("title")).toBe(false);
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
  });
});

describe("footer sanitizer — href 判定", () => {
  it.each([
    ["/about", "/about"],
    ["#top", "#top"],
    ["mailto:a@example.com", "mailto:a@example.com"],
    ["tel:10086", "tel:10086"],
    ["http://example.com/a", "http://example.com/a"],
    ["https://example.com/a", "https://example.com/a"],
  ])("放行 %s", async (input, expected) => {
    expect(await hrefOf(input)).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "//evil.example.com",
    "/\\evil.example.com",
    "ftp://example.com",
    "not a url",
    "   ",
  ])("拒绝 %s", async (input) => {
    expect(await hrefOf(input)).toBeNull();
  });

  it("拒绝含控制字符的 href", async () => {
    // &#9; 在属性里解码成制表符,trim 去不掉中间的控制字符
    const span = await renderFooter('<a href="/ok&#9;path">链</a>');
    expect(span.querySelector("a")?.hasAttribute("href")).toBe(false);
  });
});
