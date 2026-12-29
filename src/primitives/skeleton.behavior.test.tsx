// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";

import { DataRegion } from "./data-region";
import { Skeleton, SKELETON_TEXT_GAP, SKELETON_TEXT_LINE } from "./skeleton";
import { resetSkeletonDelayMs, setSkeletonDelayMs, SkeletonDelayProvider } from "./skeleton-delay";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  resetSkeletonDelayMs();
});

describe("Skeleton", () => {
  it("renders nothing before the delay, then shimmer lines", async () => {
    view = await mount(<Skeleton testId="sk" delayMs={20} />);
    expect(view.host.querySelector('[data-test-id="sk"]')).toBeNull();
    await settle(40);
    const el = view.host.querySelector('[data-test-id="sk"]');
    expect(el?.getAttribute("aria-hidden")).toBe("true");
    expect(el?.querySelectorAll('[data-part="line"].animate-shimmer').length).toBe(3);
  });

  it("shows immediately with delayMs=0 and honours shape", async () => {
    view = await mount(<Skeleton shape="circle" width={32} delayMs={0} testId="c" />);
    const el = view.host.querySelector('[data-test-id="c"]');
    expect(el?.getAttribute("data-shape")).toBe("circle");
    expect(el?.className).toContain("rounded-full");
    expect(el?.className).toContain("animate-shimmer");
  });

  it("renders the requested number of text lines", async () => {
    view = await mount(<Skeleton lines={1} delayMs={0} testId="t" />);
    expect(view.host.querySelectorAll('[data-part="line"]').length).toBe(1);
  });
});

describe("Skeleton radius", () => {
  it("缺省 control;surface 对齐卡片圆角;full 胶囊;circle 恒为全圆", async () => {
    view = await mount(
      <>
        <Skeleton shape="rect" delayMs={0} testId="a" />
        <Skeleton shape="rect" radius="surface" delayMs={0} testId="b" />
        <Skeleton shape="text" lines={2} radius="full" delayMs={0} testId="c" />
        <Skeleton shape="circle" radius="surface" delayMs={0} testId="d" />
      </>,
    );
    const el = (id: string) => view?.host.querySelector<HTMLElement>(`[data-test-id='${id}']`);
    expect(el("a")?.className).toContain("--radius-control");
    expect(el("a")?.dataset.radius).toBe("control");
    expect(el("b")?.className).toContain("rounded-[var(--radius-surface)]");
    for (const line of el("c")?.querySelectorAll("[data-part='line']") ?? []) expect(line.className).toContain("rounded-full");
    expect(el("d")?.className).toContain("rounded-full");
    expect(el("d")?.dataset.radius).toBe("full");
  });
});

describe("Skeleton delay placeholder", () => {
  const el = (id: string) => view?.host.querySelector<HTMLElement>(`[data-test-id='${id}']`) ?? null;
  const must = (id: string): HTMLElement => {
    const node = el(id);
    if (!node) throw new Error(`缺少 ${id}`);
    return node;
  };

  it("定了尺寸:延迟期间画同尺寸的不可见占位,不闪光;到期后换成闪光块", async () => {
    view = await mount(
      <>
        <Skeleton shape="rect" height={256} delayMs={20} className="mt-2" testId="r" />
        <Skeleton shape="circle" width={32} delayMs={20} testId="c" />
        <Skeleton width="50%" delayMs={20} testId="t" />
      </>,
    );
    const r = must("r");
    expect(r.style.visibility).toBe("hidden");
    expect(r.style.width).toBe("100%");
    expect(r.style.height).toBe("256px");
    expect(r.className).toContain("mt-2");
    expect(r.className).not.toContain("animate-shimmer");
    expect(r.getAttribute("aria-hidden")).toBe("true");
    expect(must("c").style.width).toBe("32px");
    expect(must("c").style.height).toBe("32px");
    expect(must("t").style.visibility).toBe("hidden");
    await settle(40);
    expect(must("r").style.visibility).toBe("");
    expect(must("r").className).toContain("animate-shimmer");
    expect(must("t").querySelectorAll("[data-part='line']").length).toBe(3);
  });

  it("定了尺寸的 text:占位与到期后同结构(同行数、同行高、同宽),高度不跳", async () => {
    view = await mount(<Skeleton width="50%" lines={2} delayMs={20} testId="t" />);
    const linesOf = () => [...must("t").querySelectorAll<HTMLElement>("[data-part='line']")];
    const pending = linesOf().map((line) => `${line.className.replace("animate-shimmer", "").replace(/\s+/g, " ").replace("block ", "")}|${line.style.width}`);
    expect(must("t").querySelector<HTMLElement>("[data-part='lines']")?.style.width).toBe("50%");
    expect(linesOf().every((line) => !line.className.includes("animate-shimmer"))).toBe(true);
    await settle(40);
    const shown = linesOf().map((line) => `${line.className.replace("animate-shimmer", "").replace(/\s+/g, " ").replace("block ", "")}|${line.style.width}`);
    expect(pending).toEqual(shown);
    expect(shown).toHaveLength(2);
    expect(must("t").style.visibility).toBe("");
  });

  it("未定尺寸:延迟期间什么都不画", async () => {
    view = await mount(<Skeleton delayMs={20} testId="u" />);
    expect(el("u")).toBeNull();
  });

  it("SkeletonDelayProvider delayMs=0 跳过延迟;显式 delayMs 仍优先", async () => {
    view = await mount(
      <SkeletonDelayProvider delayMs={0}>
        <Skeleton testId="a" />
        <Skeleton shape="rect" height={10} delayMs={5000} testId="b" />
      </SkeletonDelayProvider>,
    );
    expect(el("a")?.querySelectorAll("[data-part='line']").length).toBe(3);
    expect(el("b")?.style.visibility).toBe("hidden");
  });

  it("setSkeletonDelayMs(0) 无 Provider 也跳过延迟(Skeleton 与 DataRegion)", async () => {
    setSkeletonDelayMs(0);
    view = await mount(
      <>
        <Skeleton testId="a" />
        <DataRegion state={{ loading: true }} testId="dr">
          <span />
        </DataRegion>
      </>,
    );
    expect(el("a")?.querySelectorAll("[data-part='line']").length).toBe(3);
    expect(view.host.querySelector("[data-part='data-region-skeleton']")).not.toBeNull();
  });

  it("DataRegion 到期后,自定义骨架里未传 delayMs 的 Skeleton 立即出现(不叠加延迟)", async () => {
    view = await mount(
      <DataRegion state={{ loading: true }} skeletonDelayMs={20} skeleton={<Skeleton testId="inner" />}>
        <span />
      </DataRegion>,
    );
    expect(el("inner")).toBeNull();
    await settle(40);
    expect(el("inner")?.querySelectorAll("[data-part='line']").length).toBe(3);
  });
});

describe("Skeleton 几何跟字号档(0.34)", () => {
  it("文字条高 = --text-size-body、条距 = 行高 − 字号:每行 22px,与 text-body 文本逐行对齐", async () => {
    view = await mount(<Skeleton lines={3} delayMs={0} testId="t" />);
    const lines = document.body.querySelector("[data-test-id='t'] [data-part='lines']") as HTMLElement;
    expect(lines.className).toContain(SKELETON_TEXT_GAP);
    expect(SKELETON_TEXT_GAP).toBe("gap-[calc(var(--text-size-body-lh,22px)_-_var(--text-size-body,14px))]");
    const first = lines.querySelector("[data-part='line']") as HTMLElement;
    expect(first.className).toContain(SKELETON_TEXT_LINE);
    expect(first.className).not.toContain("h-3.5");
  });

  it("圆形缺省 36px(= 头像缺省尺寸)", async () => {
    view = await mount(<Skeleton shape="circle" delayMs={0} testId="c36" />);
    const el = document.body.querySelector<HTMLElement>("[data-test-id='c36']");
    expect(el?.style.width).toBe("36px");
    expect(el?.style.height).toBe("36px");
  });
});
