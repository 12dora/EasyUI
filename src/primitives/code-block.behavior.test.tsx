// @vitest-environment happy-dom
/**
 * 用户风险:接入页的 curl 示例 / 一次性密钥被宿主手搓的 `<pre>` 显示:长密钥撑出横向滚动看不全、限高后键盘滚不动、
 * 复制按钮压住文字;复制失败没有兜底,一次性密钥就丢了。
 * 核对:缺省换行不横滚;`scroll` 保留原样行;可滚动且有名字才可聚焦(没名字开发期警告);复制按钮复制原文、读屏名带块名、给文字让位。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CodeBlock } from "./code-block";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CURL = 'curl -X POST https://example.com/api/v1/token \\\n  -H "Authorization: Bearer <token>"';
let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

const classes = (element: Element) => (element.getAttribute("class") ?? "").split(/\s+/);

describe("CodeBlock", () => {
  it("原样显示等宽只读文本:细描边 + 控件圆角;缺省换行、不横滚、不可聚焦、没有复制按钮", async () => {
    view = await mount(<CodeBlock code={CURL} testId="sample" />);
    const pre = byTestId(view.host, "sample-code");
    expect(pre.tagName).toBe("PRE");
    expect(pre.querySelector("code")?.textContent).toBe(CURL);
    expect(classes(pre)).toEqual(expect.arrayContaining(["font-mono", "border", "border-hairline", "rounded-[var(--radius-control)]", "whitespace-pre-wrap", "break-all"]));
    expect(classes(pre).some((cls) => cls.startsWith("overflow-x"))).toBe(false);
    expect(pre.hasAttribute("tabindex")).toBe(false);
    expect(pre.getAttribute("data-overflow")).toBe("wrap");
    expect(view.host.querySelector("button")).toBeNull();
    expect(byTestId(view.host, "sample").getAttribute("data-part")).toBe("code-block");
  });

  it("scroll:保留原样的行、横向滚动,块可聚焦;给 label 即有名字的区域", async () => {
    view = await mount(<CodeBlock code={CURL} overflow="scroll" label="请求示例" language="bash" testId="sample" />);
    const pre = byTestId(view.host, "sample-code");
    expect(classes(pre)).toEqual(expect.arrayContaining(["overflow-x-auto", "whitespace-pre"]));
    expect(classes(pre)).not.toContain("whitespace-pre-wrap");
    expect(pre.getAttribute("tabindex")).toBe("0");
    expect(pre.getAttribute("role")).toBe("region");
    expect(pre.getAttribute("aria-label")).toBe("请求示例");
    expect(byTestId(view.host, "sample").getAttribute("data-language")).toBe("bash");
  });

  it("maxHeight:块内纵向滚动(数字为 px,字符串原样);有 label 才可聚焦,没有 label 时开发期警告", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    view = await mount(<CodeBlock code={CURL} maxHeight={120} label="同步日志" testId="a" />);
    const pre = byTestId(view.host, "a-code");
    expect(pre.style.maxHeight).toBe("120px");
    expect(pre.style.overflowY).toBe("auto");
    expect(pre.getAttribute("tabindex")).toBe("0");
    expect(warn).not.toHaveBeenCalled();
    await view.unmount();
    view = await mount(<CodeBlock code={CURL} maxHeight="12rem" testId="b" />);
    const unlabelled = byTestId(view.host, "b-code");
    expect(unlabelled.style.maxHeight).toBe("12rem");
    expect(unlabelled.hasAttribute("tabindex")).toBe(false);
    expect(unlabelled.hasAttribute("role")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("CodeBlock");
  });

  it("复制按钮的读屏名带上块名;宿主 labels.copy 优先;英文按英文拼", async () => {
    view = await mount(<CodeBlock code="x" copy label="客户端密钥" testId="a" />);
    expect(byTestId(view.host, "a-copy").getAttribute("aria-label")).toBe("复制客户端密钥");
    await view.unmount();
    view = await mount(<CodeBlock code="x" copy={{ locale: "en" }} label="Client secret" testId="b" />);
    expect(byTestId(view.host, "b-copy").getAttribute("aria-label")).toBe("Copy Client secret");
    await view.unmount();
    view = await mount(<CodeBlock code="x" copy={{ labels: { copy: "拷贝" } }} label="密钥" testId="c" />);
    expect(byTestId(view.host, "c-copy").getAttribute("aria-label")).toBe("拷贝");
    await view.unmount();
    view = await mount(<CodeBlock code="x" copy testId="d" />);
    expect(byTestId(view.host, "d-copy").getAttribute("aria-label")).toBe("复制");
  });

  it("copy:右上角仅图标的复制按钮,复制原文;文字右侧让位", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const onCopied = vi.fn();
    view = await mount(<CodeBlock code="ea_demo_XXXXXXXX" copy={{ onCopied }} testId="secret" />);
    expect(classes(byTestId(view.host, "secret-code"))).toContain("pr-10");
    const button = byTestId(view.host, "secret-copy");
    expect(button.tagName).toBe("BUTTON");
    await click(button);
    await act(async () => {
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith("ea_demo_XXXXXXXX");
    expect(onCopied).toHaveBeenCalledWith("ea_demo_XXXXXXXX");
  });
});
