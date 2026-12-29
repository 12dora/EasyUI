// @vitest-environment happy-dom
/**
 * 用户风险:贴边卡片(Card flush)里宿主手写 `px-2 ws-md:px-3` 给页签条 / 面板补内边距,
 * 面板里的 Section 又按贴边卡片补一次 —— 标题多缩进一截;各页手写的数值也与卡片尺寸档不一致。
 * `TabList inset` / `TabPanel inset` / `TabSwitchPanel inset` / `CardInset` 按卡片尺寸补回内边距,
 * 并让子孙按「不贴边」处理(只补一次)。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardHeader, CardInset } from "./card";
import { Section } from "./section";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";
import { TabList, TabPanel } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
const padX = (el: Element | null | undefined) => classes(el).filter((c) => /^(ws-md:)?px-/.test(c));
const padY = (el: Element | null | undefined) => classes(el).filter((c) => /^py-/.test(c));
/** sm 卡片的内边距:`--ui-card-pad` 封顶 12px(紧凑 8、适中 / 宽松 12),随「行距」。 */
const SM_PX = "px-[min(var(--ui-card-pad,12px),12px)]";
const SM_PY = "py-[min(var(--ui-card-pad,12px),12px)]";
const TABS = [
  { key: "a", label: "甲" },
  { key: "b", label: "乙" },
];

const strip = <TabList idBase="t" aria-label="类型" tabs={TABS} activeKey="a" onSelect={() => undefined} inset testId="strip" />;
const inner = (
  <Section title="业务分类" flush testId="sec">
    <table data-test-id="tbl" />
  </Section>
);

describe("TabPanel inset", () => {
  it("贴边 sm 卡片:x 只补 sm 档的 px(随行距);里面的 Section 不再按贴边卡片缩进", async () => {
    installReducedMotion(true);
    view = await mount(
      <Card size="sm" flush>
        {strip}
        <TabPanel idBase="t" activeKey="a" inset="x" testId="panel">
          {inner}
        </TabPanel>
      </Card>,
    );
    const panel = byTestId(view.host, "panel");
    expect(padX(panel)).toEqual([SM_PX]);
    expect(padY(panel)).toEqual([]);
    expect(padX(byTestId(view.host, "sec").querySelector("header"))).toEqual([]);
    expect(padX(byTestId(view.host, "strip"))).toEqual([SM_PX]);
  });

  it("xy 再补同档 py;md 卡片取 --ui-card-pad 的 px / py;宿主 className 保留", async () => {
    installReducedMotion(true);
    view = await mount(
      <Card flush>
        <TabPanel idBase="t" activeKey="a" inset="xy" className="min-h-0" testId="panel">
          x
        </TabPanel>
      </Card>,
    );
    const panel = byTestId(view.host, "panel");
    expect(classes(panel)).toEqual(expect.arrayContaining(["px-[var(--ui-card-pad,16px)]", "py-[var(--ui-card-pad,16px)]", "min-h-0"]));
  });

  it("不在贴边卡片里(普通卡片 / 卡片外)无效果;不传 inset 时贴边卡片里的 Section 照常补内边距", async () => {
    installReducedMotion(true);
    view = await mount(
      <>
        <Card>
          <TabPanel idBase="t" activeKey="a" inset="xy" testId="padded">
            x
          </TabPanel>
        </Card>
        <TabPanel idBase="u" activeKey="a" inset="x" testId="bare">
          x
        </TabPanel>
        <Card size="sm" flush>
          <TabList idBase="v" aria-label="类型" tabs={TABS} activeKey="a" onSelect={() => undefined} testId="plain-strip" />
          <TabPanel idBase="v" activeKey="a" testId="plain">
            {inner}
          </TabPanel>
        </Card>
      </>,
    );
    expect(padX(byTestId(view.host, "padded"))).toEqual([]);
    expect(padY(byTestId(view.host, "padded"))).toEqual([]);
    expect(byTestId(view.host, "bare").getAttribute("class")).toBeNull();
    expect(padX(byTestId(view.host, "plain-strip"))).toEqual([]);
    expect(padX(byTestId(view.host, "plain").querySelector("header"))).toEqual([SM_PX]);
  });
});

describe("TabSwitchPanel inset", () => {
  it("同 TabPanel:补回内边距,里面的 CardHeader 不再补", async () => {
    installReducedMotion(true);
    view = await mount(
      <Card size="sm" flush>
        <TabSwitch idBase="s" activeKey="a" order={["a", "b"]}>
          <TabSwitchPanel tab="a" inset="xy" testId="panel">
            <CardHeader title="小标题" testId="hdr" />
          </TabSwitchPanel>
        </TabSwitch>
      </Card>,
    );
    expect(classes(byTestId(view.host, "panel"))).toEqual(expect.arrayContaining([SM_PX, SM_PY]));
    expect(padX(byTestId(view.host, "hdr"))).toEqual([]);
  });
});

describe("CardInset", () => {
  it("页签条 + 筛选一行:补 px,排版类保留,子孙按不贴边处理;卡片外只是普通 div", async () => {
    installReducedMotion(true);
    view = await mount(
      <>
        <Card size="sm" flush>
          <CardInset className="flex items-center gap-3" testId="row">
            <TabList idBase="t" aria-label="类型" tabs={TABS} activeKey="a" onSelect={() => undefined} inset testId="strip" />
            {inner}
          </CardInset>
        </Card>
        <CardInset testId="outside">x</CardInset>
      </>,
    );
    const row = byTestId(view.host, "row");
    expect(row.getAttribute("data-part")).toBe("card-inset");
    expect(classes(row)).toEqual([SM_PX, "flex", "items-center", "gap-3"]);
    // 已在补过内边距的一行里:TabList inset / Section 都不再补。
    expect(padX(byTestId(view.host, "strip"))).toEqual([]);
    expect(padX(byTestId(view.host, "sec").querySelector("header"))).toEqual([]);
    expect(byTestId(view.host, "outside").getAttribute("class")).toBeNull();
  });
});
