// @vitest-environment happy-dom
/**
 * User risk: in-flight statuses (审批中/草稿/已发出…) must read as caution (true amber),
 * not as the blue `amber` accent that marks selection.
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Badge } from "./badge";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Badge tones", () => {
  it("renders warning with status-pending tokens", async () => {
    view = await mount(<Badge tone="warning">x</Badge>);
    const cls = view.host.querySelector("span")?.className ?? "";
    expect(cls).toContain("--status-pending");
    expect(cls).not.toContain("var(--amber)");
  });

  it("keeps info as the blue accent token", async () => {
    view = await mount(<Badge tone="info">x</Badge>);
    expect(view.host.querySelector("span")?.className).toContain("var(--amber)");
  });
});

describe("Badge passthrough", () => {
  it("forwards data-* / aria-* / id / title and maps testId to data-test-id", async () => {
    view = await mount(
      <Badge tone="success" testId="b1" id="badge-1" title="已启用" aria-label="状态:已启用" data-part="custom-badge">
        x
      </Badge>,
    );
    const span = view.host.querySelector("span");
    expect(span?.getAttribute("data-test-id")).toBe("b1");
    expect(span?.id).toBe("badge-1");
    expect(span?.getAttribute("title")).toBe("已启用");
    expect(span?.getAttribute("aria-label")).toBe("状态:已启用");
    expect(span?.getAttribute("data-part")).toBe("custom-badge");
  });

  it("does not change the rendered classes", async () => {
    view = await mount(<Badge tone="success">x</Badge>);
    const plain = view.host.querySelector("span")?.className;
    await view.unmount();
    view = await mount(
      <Badge tone="success" testId="b2" data-kind="success" title="t">
        x
      </Badge>,
    );
    expect(view.host.querySelector("span")?.className).toBe(plain);
  });

  it("omits data-test-id when no testId is given", async () => {
    view = await mount(<Badge>x</Badge>);
    expect(view.host.querySelector("span")?.hasAttribute("data-test-id")).toBe(false);
  });
});

describe("Badge font", () => {
  // 徽标里常带日期(「草稿 2026-10-13」):用正文字体与卡片上其他日期一致,数字等宽保留。
  it("uses the body font with tabular numbers, never font-mono", async () => {
    view = await mount(<Badge tone="warning">草稿 2026-10-13</Badge>);
    const cls = view.host.querySelector("span")?.className ?? "";
    expect(cls).not.toContain("font-mono");
    expect(cls).toContain("font-sans");
    expect(cls).toContain("tabular-nums");
    // 盒高 20px(text-caption 的 16 行高 + 2 内边距 + 2 边框)= 正文行高,放进一行文字不撑高。
    expect(cls).toContain("px-1.5 py-px");
    expect(cls).not.toContain("py-0.5");
    expect(cls).toContain("text-caption");
    expect(cls).toContain("border");
  });
});

describe("Badge semantic tones", () => {
  // 语义名是唯一写法:旧色调名已删除,类型层与运行时都不再接受。
  const TOKENS: ReadonlyArray<[Parameters<typeof Badge>[0]["tone"], string]> = [
    ["success", "--evergreen-ink"],
    ["danger", "--signal-ink"],
    ["info", "var(--amber)"],
    ["action", "bg-action"],
    ["neutral", "bg-paper-soft"],
    ["progress", "--bond"],
    ["muted", "text-ink-faint"],
  ];

  it.each(TOKENS)("%s renders with %s", async (tone, token) => {
    view = await mount(<Badge tone={tone}>x</Badge>);
    expect(view.host.querySelector("span")?.className).toContain(token);
  });

  it("rejects the removed legacy tone names at the type level", () => {
    // @ts-expect-error amber 已删除,改用 info
    const bad = <Badge tone="amber">x</Badge>;
    expect(bad).toBeTruthy();
  });

  it("warning is the true amber status ramp, not the blue accent", async () => {
    view = await mount(<Badge tone="warning">待审批</Badge>);
    const cls = view.host.querySelector("span")?.className ?? "";
    expect(cls).toContain("--status-pending");
    expect(cls).not.toContain("var(--amber)");
  });
});

describe("Badge tones", () => {
  it("status badges carry no data-variant", async () => {
    view = await mount(<Badge tone="success">已启用</Badge>);
    expect(view.host.querySelector("span")?.hasAttribute("data-variant")).toBe(false);
  });

  it("rejects categorical tones and variant at the type level", () => {
    // @ts-expect-error plum 不是状态色调
    const bad = <Badge tone="plum">多选</Badge>;
    expect(bad).toBeTruthy();
  });
});
