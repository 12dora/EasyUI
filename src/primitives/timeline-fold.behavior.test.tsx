// @vitest-environment happy-dom
/**
 * 用户风险:长流程链在侧滑里把当前 / 受阻步折掉;折叠行点不开或读屏不知道能展开(缺 aria-expanded);
 * 并行在办没有提示;分批明细里受阻的批次没自动展开;容器宽度换档后可见步数不变。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let containerWidth = 0;

vi.mock("./element-width-core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./element-width-core")>()),
  useElementWidth: (_element: unknown, select: (width: number, previous: unknown) => unknown, enabled = true) =>
    enabled && containerWidth > 0 ? select(containerWidth, undefined) : undefined,
}));

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Timeline, type TimelineItem } from "./timeline";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(false);
  containerWidth = 0;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 12 步:1–6 完成,7 受阻,8 在办,9–12 未开始。 */
const LONG: TimelineItem[] = [
  ...["需求申请", "预算审批", "供应商询价", "比价确认", "合同签署", "下单确认"].map((title, i) => ({ key: `s${i + 1}`, title, state: "done" as const, meta: `12-0${i + 1}` })),
  { key: "s7", title: "到货验收", state: "blocked", actor: "验收组", status: "数量与清单不符，待复核", action: <button type="button" data-test-id="act">处理</button> },
  { key: "s8", title: "入库登记", state: "current", actor: "库房", status: "待入库" },
  ...["发票核对", "付款审批", "财务结算", "归档"].map((title, i) => ({ key: `s${i + 9}`, title, state: "upcoming" as const })),
];

function stepKeys(host: HTMLElement): string[] {
  return [...host.querySelectorAll<HTMLElement>("ol[data-test-id='tl'] > li")].map((li) =>
    li.dataset.part === "steps-fold" ? `fold:${li.querySelector("button")?.textContent ?? ""}` : (li.dataset.testId ?? "").replace("tl-item-", ""),
  );
}

describe("Timeline steps fold", () => {
  it("固定预算 5:折掉最早完成与远处未开始;受阻 / 当前不折;折叠行文案与 aria-expanded", async () => {
    view = await mount(<Timeline variant="steps" items={LONG} fold={{ budget: 5 }} testId="tl" />);
    expect(stepKeys(view.host)).toEqual(["fold:已完成 5 步 · 最近：合同签署 12-05", "s6", "s7", "s8", "s9", "s10", "fold:后续 2 步：财务结算、归档"]);
    const toggles = view.host.querySelectorAll<HTMLButtonElement>("[data-part='steps-fold'] button");
    expect([...toggles].map((b) => b.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
    const listId = view.host.querySelector("ol[data-test-id='tl']")?.id;
    expect(listId).toBeTruthy();
    expect([...toggles, view.host.querySelector("[data-test-id='tl-expand-all']")!].map((b) => b.getAttribute("aria-controls"))).toEqual([listId, listId, listId]);
    // 连接线分界按全部步骤:s6 之前(含被折的 s1–s5)都算走过,s6 → s7 起是没走过。
    expect(view.host.querySelector("[data-test-id='tl-item-s6'] [data-connector]")?.getAttribute("data-connector")).toBe("pending");
    expect(view.host.querySelector("[data-part='steps-fold'] [data-connector]")?.getAttribute("data-connector")).toBe("done");
    expect(view.host.querySelectorAll("[aria-current='step']")).toHaveLength(2);
    expect(view.host.querySelector("[data-step-node='blocked']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='tl-item-s7'] .sr-only")?.textContent).toContain("受阻");
    expect(view.host.querySelector("[data-test-id='tl-item-s7'] [data-part='step-status']")?.textContent).toContain("数量与清单不符");
    expect(view.host.querySelector("[data-test-id='act']")).not.toBeNull();
    expect(view.host.querySelector("[data-part='steps-active']")?.textContent).toBe("当前 2 个环节在办理");
  });

  it("点开一段只展开这一段;展开全部 / 收起(收起走退场动画,MotionPolicy none 下立即卸载)", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Timeline variant="steps" items={LONG} fold={{ budget: 5 }} testId="tl" />
      </MotionPolicy>,
    );
    const first = view.host.querySelector<HTMLButtonElement>("[data-part='steps-fold'] button")!;
    await click(first);
    expect(first.getAttribute("aria-expanded")).toBe("true");
    expect(stepKeys(view.host).slice(0, 6)).toEqual(["fold:已完成 5 步 · 最近：合同签署 12-05", "s1", "s2", "s3", "s4", "s5"]);
    expect(stepKeys(view.host).at(-1)).toBe("fold:后续 2 步：财务结算、归档");

    const all = view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-expand-all']")!;
    expect(all.textContent).toBe("展开全部 12 步");
    await click(all);
    expect(all.getAttribute("aria-expanded")).toBe("true");
    expect(all.textContent).toBe("收起");
    expect(stepKeys(view.host)).toHaveLength(12);
    await click(all);
    expect(stepKeys(view.host)).toHaveLength(7);

    // 默认动效下点击收起时,被折叠步骤保留在退场态(data-open=false / aria-hidden=true)而非瞬间消失
    await view.unmount();
    view = await mount(<Timeline variant="steps" items={LONG} fold={{ budget: 5 }} testId="tl" />);
    await click(view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-expand-all']")!);
    await click(view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-expand-all']")!);
    const closing = view.host.querySelector<HTMLElement>("[data-test-id='tl-item-s1']")!;
    expect(closing.dataset.open).toBe("false");
    expect(closing.getAttribute("aria-hidden")).toBe("true");
  });

  it("展开全部后容器变宽使 s11 从折叠段转为常显,行不重挂载且子明细状态保留", async () => {
    const itemsWithParts: TimelineItem[] = LONG.map((item) =>
      item.key === "s11" ? { ...item, parts: [{ key: "p1", title: "第 1 批", state: "done" }] } : item,
    );
    containerWidth = 400;
    view = await mount(
      <MotionPolicy level="none">
        <Timeline variant="steps" items={itemsWithParts} fold testId="tl" />
      </MotionPolicy>,
    );
    // 400px(预算 5): s11 属于折叠段(未展开前不在 DOM 中)
    expect(view.host.querySelector("[data-test-id='tl-item-s11']")).toBeNull();
    await click(view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-expand-all']")!);
    const s11PartsBtn = view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-parts-s11']")!;
    await click(s11PartsBtn);
    expect(s11PartsBtn.getAttribute("aria-expanded")).toBe("true");
    const s11NodeBefore = view.host.querySelector<HTMLElement>("[data-test-id='tl-item-s11']")!;

    // 1200px(预算 7): s11 从折叠段转为常显步骤,DOM 节点不重挂载且明细保持展开
    containerWidth = 1200;
    await view.rerender(
      <MotionPolicy level="none">
        <Timeline variant="steps" items={itemsWithParts} fold testId="tl" />
      </MotionPolicy>,
    );
    expect(view.host.querySelector<HTMLElement>("[data-test-id='tl-item-s11']")).toBe(s11NodeBefore);
    expect(view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-parts-s11']")?.getAttribute("aria-expanded")).toBe("true");
    // 收起「展开全部」后 s11 仍留在 DOM 中(证明分类确实已从折叠段变为常显)
    await click(view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-expand-all']")!);
    expect(view.host.querySelector<HTMLElement>("[data-test-id='tl-item-s11']")).toBe(s11NodeBefore);
    expect(view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-parts-s11']")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("总步数 ≤ 预算 + 1 不折、无底部链接;只有一个在办时不出顶部提示", async () => {
    const six = LONG.slice(0, 6).concat({ key: "x", title: "开票", state: "current" });
    view = await mount(<Timeline variant="steps" items={six} fold={{ budget: 6 }} testId="tl" />);
    expect(view.host.querySelector("[data-part='steps-fold']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='tl-expand-all']")).toBeNull();
    expect(view.host.querySelector("[data-part='steps-active']")).toBeNull();
  });

  it("fold=true 按容器宽度取档:窄容器 5 步,宽容器不折", async () => {
    containerWidth = 400;
    view = await mount(<Timeline variant="steps" items={LONG} fold testId="tl" />);
    expect(view.host.querySelectorAll("ol[data-test-id='tl'] > li:not([data-part='steps-fold'])")).toHaveLength(5);
    await view.unmount();
    containerWidth = 900;
    view = await mount(<Timeline variant="steps" items={LONG.slice(4)} fold testId="tl" />);
    expect(view.host.querySelector("[data-part='steps-fold']")).toBeNull();
  });

  it("英文目录:折叠行、展开全部、在办提示都不含中文", async () => {
    view = await mount(<Timeline variant="steps" items={LONG.map((item) => ({ ...item, label: item.key }))} fold={{ budget: 5 }} locale="en" testId="tl" />);
    const text = [...view.host.querySelectorAll("[data-part='steps-fold'], [data-part='steps-active'], [data-test-id='tl-expand-all']")].map((el) => el.textContent).join("|");
    for (const part of ["2 steps in progress", "5 steps done · latest: s5 12-05", "2 more steps: s11, s12", "Show all 12 steps"]) expect(text).toContain(part);
    expect(text).not.toMatch(/[一-鿿]/);
  });
});

describe("Timeline steps parts", () => {
  const PARTS: TimelineItem[] = [
    {
      key: "ship",
      title: "分批到货",
      state: "current",
      partsSummary: "4 批：已到货 2 · 运输中 1 · 待确认 1",
      partsMore: <a href="#fulfil" data-test-id="more">查看全部批次</a>,
      parts: [
        { key: "t1", title: "第 1 批", state: "done", meta: "12-08" },
        { key: "t2", title: "第 2 批", state: "done", meta: "12-09" },
        { key: "t3", title: "第 3 批", state: "current", status: "运输中" },
        { key: "t4", title: "第 4 批", state: "upcoming" },
      ],
    },
  ];

  it("收起时一行汇总,展开至多 3 项(在办在前)+ 还有 N 项 + 宿主链接", async () => {
    view = await mount(<Timeline variant="steps" items={PARTS} testId="tl" />);
    const toggle = view.host.querySelector<HTMLButtonElement>("[data-test-id='tl-parts-ship']")!;
    expect(toggle.textContent).toContain("4 批：已到货 2");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(view.host.querySelector("[data-part='step-parts-list']")).toBeNull();
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const shown = [...view.host.querySelectorAll("[data-part='step-part']")].map((li) => li.textContent);
    expect(shown).toHaveLength(3);
    expect(shown[0]).toContain("第 3 批");
    expect(shown[1]).toContain("第 2 批");
    expect(view.host.querySelector("[data-part='step-parts-more']")?.textContent).toContain("还有 1 项");
    expect(view.host.querySelector("[data-test-id='more']")).not.toBeNull();
  });

  it("有受阻的批次:步骤标记取受阻,明细默认展开", async () => {
    const blocked: TimelineItem[] = [{ ...PARTS[0]!, parts: [...PARTS[0]!.parts!, { key: "t5", title: "第 5 批", state: "blocked", status: "包装破损待核验" }] }];
    view = await mount(<Timeline variant="steps" items={blocked} testId="tl" />);
    expect(view.host.querySelector("[data-test-id='tl-item-ship'] [data-step-node]")?.getAttribute("data-step-node")).toBe("blocked");
    expect(view.host.querySelector("[data-test-id='tl-parts-ship']")?.getAttribute("aria-expanded")).toBe("true");
    expect(view.host.querySelector("[data-part='step-part']")?.textContent).toContain("第 3 批");
  });

  it("不开 fold、两个当前步(审批并行分支):DOM 仍与以前一致,根是 ol,无提示", async () => {
    const parallel: TimelineItem[] = [
      { key: "a", title: "提交", state: "done" },
      { key: "b", title: "财务审批", state: "current" },
      { key: "c", title: "法务审批", state: "current" },
    ];
    view = await mount(<Timeline variant="steps" items={parallel} testId="tl" />);
    expect(view.host.firstElementChild?.tagName).toBe("OL");
    expect(view.host.querySelector("[data-part='steps-active']")).toBeNull();
    expect(view.host.querySelector("ol")?.hasAttribute("id")).toBe(false);
    expect(view.host.querySelectorAll("[aria-current='step']")).toHaveLength(2);
  });

  it("后来才出现受阻的批次:明细自动展开", async () => {
    const calm: TimelineItem[] = [{ key: "ship", title: "分批到货", state: "current", parts: [{ key: "t1", title: "第 1 批", state: "current" }] }];
    view = await mount(<Timeline variant="steps" items={calm} testId="tl" />);
    expect(view.host.querySelector("[data-test-id='tl-parts-ship']")?.getAttribute("aria-expanded")).toBe("false");
    await view.rerender(<Timeline variant="steps" items={[{ ...calm[0]!, parts: [{ key: "t1", title: "第 1 批", state: "blocked" }] }]} testId="tl" />);
    expect(view.host.querySelector("[data-test-id='tl-parts-ship']")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("不开 fold、单一当前步时 DOM 与以前一致:根就是 ol,无外层包裹", async () => {
    view = await mount(<Timeline variant="steps" items={[{ key: "a", title: "提交", state: "done" }, { key: "b", title: "审批", state: "current" }]} testId="tl" />);
    expect(view.host.querySelector("[data-part='timeline-steps']")).toBeNull();
    expect(view.host.firstElementChild?.tagName).toBe("OL");
  });
});
