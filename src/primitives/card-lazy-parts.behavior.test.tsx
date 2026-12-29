// @vitest-environment happy-dom
/**
 * 用户风险:每个用卡片的页面都要多下载可折叠卡片与标题带动作槽的代码(0.98 起每页约 +5 kB gzip);
 * 改成按需分包后,分包慢时可折叠卡片首帧展开 / 收起不对、标题跳动。
 * 钉住:不可折叠、没有动作的卡片从不加载这两个分包;可折叠卡片分包到达前的占位按 `open ?? defaultOpen` 画出同版面
 * (收起态正文已藏、标题带无底线、箭头位已留),标题带动作的占位先画前 2 个动作文字;到达后换成成品。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { CardBodyProps, CardHeaderProps, CardProps } from "./card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const parts = vi.hoisted(() => ({ gate: Promise.resolve(), loads: { collapsible: 0, actions: 0 } }));
const SOURCE_DIR = __dirname;

let view: MountedView | null = null;
let release: () => void = () => undefined;

interface CardModule {
  Card: ComponentType<CardProps>;
  CardHeader: ComponentType<CardHeaderProps>;
  CardBody: ComponentType<CardBodyProps>;
}

/** 每个用例一份全新的模块:分包缓存不跨用例;可折叠实现挂在 `parts.gate` 上并计数。 */
async function loadCard(): Promise<CardModule> {
  vi.resetModules();
  vi.doMock("./card-collapsible", async () => {
    parts.loads.collapsible += 1;
    await parts.gate;
    return vi.importActual<typeof import("./card-collapsible")>("./card-collapsible");
  });
  const module = await import("./card");
  return { Card: module.Card, CardHeader: module.CardHeader, CardBody: module.CardBody };
}

/** 只取标题带(不经 `card.tsx`:它为公开 API 原名再导出 `CardHeaderActions`);动作槽分包挂在 `parts.gate` 上并计数。 */
async function loadHeader(): Promise<ComponentType<CardHeaderProps>> {
  vi.resetModules();
  vi.doMock("./card-header-actions", async () => {
    parts.loads.actions += 1;
    await parts.gate;
    return vi.importActual<typeof import("./card-header-actions")>("./card-header-actions");
  });
  return (await import("./card-header")).CardHeader;
}

async function until(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 150 && !condition(); attempt++) await settle(20);
}

beforeEach(() => {
  parts.loads = { collapsible: 0, actions: 0 };
  parts.gate = new Promise<void>((resolve) => {
    release = resolve;
  });
});

afterEach(async () => {
  release();
  await view?.unmount();
  view = null;
  vi.doUnmock("./card-collapsible");
  vi.doUnmock("./card-header-actions");
});

describe("Card 按需分包", () => {
  it("不可折叠的卡片从不加载可折叠实现;标题带 / 分区只按需引用动作槽(源码里没有对它与 inline-actions 的静态值引用)", async () => {
    const { Card, CardHeader, CardBody } = await loadCard();
    view = await mount(
      <Card testId="plain">
        <CardHeader title="客户信息" status={<span>已生效</span>} />
        <CardBody>正文</CardBody>
      </Card>,
    );
    await settle(30);
    expect(parts.loads.collapsible).toBe(0);
    expect(view.host.querySelector("[data-test-id='plain']")?.getAttribute("data-collapsible")).toBeNull();
    for (const file of ["card-header.tsx", "section.tsx", "card.tsx"]) {
      const source = readFileSync(join(SOURCE_DIR, file), "utf8");
      expect(source).not.toMatch(/^import \{[^}]*\} from "\.\/(inline-actions|card-collapsible|collapse-reveal)";/m);
    }
    for (const file of ["card-header.tsx", "section.tsx"]) {
      expect(readFileSync(join(SOURCE_DIR, file), "utf8")).not.toMatch(/^import \{[^}]*\} from "\.\/card-header-actions";/m);
    }
  });

  it("标题带没有动作时不加载动作槽;有动作时分包到达前就是可点的真按钮(前 2 个 + 「⋯」),到达后换成按宽度折叠的成品", async () => {
    const CardHeader = await loadHeader();
    view = await mount(<CardHeader title="客户信息" />);
    await settle(30);
    expect(parts.loads.actions).toBe(0);
    await view.unmount();
    const onView = vi.fn();
    view = await mount(
      <CardHeader title="审批记录" actions={[{ key: "view", label: "查看", onSelect: onView, testId: "h-view" }, { key: "export", label: "导出", href: "/export", testId: "h-export" }, { key: "print", label: "打印" }]} />,
    );
    const bar = view.host.querySelector<HTMLElement>("[data-part='header-actions']")!;
    expect(bar.getAttribute("data-pending")).toBe("true");
    expect(bar.textContent).toBe("查看导出");
    // 加载期间点击 / 链接照常生效
    await act(async () => view!.host.querySelector<HTMLButtonElement>("[data-test-id='h-view']")!.click());
    expect(onView).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector("[data-test-id='h-export']")?.getAttribute("href")).toBe("/export");
    expect(view.host.querySelector("[aria-haspopup='menu']")).not.toBeNull();
    release();
    await until(() => view!.host.querySelector("[data-part='header-actions']")?.getAttribute("data-pending") === null);
    expect(parts.loads.actions).toBe(1);
    expect(view.host.querySelector("[data-test-id='h-view']")).not.toBeNull();
  }, 15_000);

  it("可折叠卡片分包到达前:defaultOpen=false 首帧即收起(正文藏起、无底线、箭头位已留),到达后成品同态", async () => {
    const { Card, CardHeader, CardBody } = await loadCard();
    view = await mount(
      <Card collapsible defaultOpen={false} testId="lazy">
        <CardHeader title="审批记录" actions={[{ key: "view", label: "查看", testId: "lazy-view" }, { key: "export", label: "导出" }]} />
        <CardBody>审批明细</CardBody>
      </Card>,
    );
    const card = view.host.querySelector<HTMLElement>("[data-test-id='lazy']")!;
    expect(card.getAttribute("data-collapsible")).toBe("true");
    expect(card.getAttribute("data-open")).toBe("false");
    expect(card.className).toContain("[&>[data-part=card-header]~*]:hidden");
    expect(card.querySelector("[data-part='card-header']")?.getAttribute("data-divider")).toBeNull();
    const placeholder = card.querySelector("[data-part='card-collapse-toggle-placeholder']");
    expect(placeholder?.textContent).toBe("审批记录");
    expect(placeholder?.firstElementChild?.className).toContain("size-4");

    release();
    await until(() => card.querySelector("[data-part='card-collapse-toggle']") !== null && card.querySelector("[data-test-id='lazy-view']") !== null);
    const live = view.host.querySelector<HTMLElement>("[data-test-id='lazy']")!;
    expect(live.getAttribute("data-open")).toBe("false");
    expect(live.querySelector("[data-part='card-collapse-toggle']")?.getAttribute("aria-expanded")).toBe("false");
    expect(live.querySelector("[data-test-id='lazy-body']")?.getAttribute("data-open")).toBe("false");
  }, 15_000);

  it("可折叠卡片分包到达前:缺省展开时正文照常显示、标题带有底线", async () => {
    const { Card, CardHeader, CardBody } = await loadCard();
    view = await mount(
      <Card collapsible testId="open">
        <CardHeader title="审批记录" />
        <CardBody>审批明细</CardBody>
      </Card>,
    );
    const card = view.host.querySelector<HTMLElement>("[data-test-id='open']")!;
    expect(card.getAttribute("data-open")).toBe("true");
    expect(card.className).not.toContain("[&>[data-part=card-header]~*]:hidden");
    expect(card.querySelector("[data-part='card-header']")?.getAttribute("data-divider")).toBe("true");
    expect(card.textContent).toContain("审批明细");
  });
});
