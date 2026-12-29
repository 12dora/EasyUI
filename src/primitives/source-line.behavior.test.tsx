// @vitest-environment happy-dom
/**
 * 用户风险:口径 / 来源说明各页各写各的字号和分隔符、被截断、空数据留一行空白、
 * 只能放在图表卡片里(普通卡片只好造一个假图表)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card, CardBody, CardFooter } from "./card";
import { ChartCard } from "./chart-card";
import { SourceLine } from "./source-line";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const line = () => view?.host.querySelector<HTMLElement>('[data-part="source-line"]') ?? null;

describe("SourceLine", () => {
  it("prints 口径 · sample · date · source with caption tone and tabular digits", async () => {
    view = await mount(<SourceLine basis="100 条抽样" sample={100} asOf="2026-11-05" source="eval-v1" testId="s" />);
    expect(line()?.textContent).toBe("口径：100 条抽样·样本 100·2026-11-05·eval-v1");
    expect(line()?.className).toContain("text-caption");
    expect(line()?.className).toContain("text-ink-faint");
    expect(line()?.className).toContain("tabular-nums");
    expect(line()?.className).toContain("flex-wrap");
    expect(line()?.getAttribute("data-test-id")).toBe("s");
  });

  it("separators are decorative and only appear between clauses", async () => {
    view = await mount(<SourceLine basis="x" asOf="2026-11-05" />);
    const seps = [...view.host.querySelectorAll('[data-part="source-line-sep"]')];
    expect(seps).toHaveLength(1);
    expect(seps[0]?.getAttribute("aria-hidden")).toBe("true");
    await view.rerender(<SourceLine source="only" />);
    expect(view.host.querySelectorAll('[data-part="source-line-sep"]')).toHaveLength(0);
  });

  it("children are the trailing clause", async () => {
    view = await mount(<SourceLine basis="按到账日期">不含退款</SourceLine>);
    expect(line()?.textContent).toBe("口径：按到账日期·不含退款");
  });

  it("renders nothing when there is nothing to say", async () => {
    view = await mount(<SourceLine asOf={null} sample={null} />);
    expect(line()).toBeNull();
    expect(view.host.innerHTML).toBe("");
  });

  it("date uses the business zone day; timeZone overrides", async () => {
    view = await mount(<SourceLine asOf="2026-11-05T20:00:00Z" />);
    expect(line()?.textContent).toBe("2026-11-06");
    await view.rerender(<SourceLine asOf="2026-11-05T20:00:00Z" timeZone="UTC" />);
    expect(line()?.textContent).toBe("2026-11-05");
  });

  it("href adds a caption-size link with the default label; onLinkClick works without href", async () => {
    view = await mount(<SourceLine basis="x" href="/docs/basis" testId="s" />);
    const link = byTestId(view.host, "s-link");
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/docs/basis");
    expect(link.textContent).toBe("查看口径");
    const onLinkClick = vi.fn();
    await view.rerender(<SourceLine basis="x" onLinkClick={onLinkClick} linkLabel="明细" testId="s" />);
    const button = byTestId(view.host, "s-link");
    expect(button.textContent).toBe("明细");
    await click(button);
    expect(onLinkClick).toHaveBeenCalledTimes(1);
  });

  it("english defaults follow locale, labels override per key", async () => {
    view = await mount(<SourceLine basis="blind review" sample={20} href="/b" locale="en" />);
    expect(line()?.textContent).toBe("Basis: blind review·n = 20·View basis");
    await view.rerender(<SourceLine basis="x" labels={{ basis: "Scope: " }} locale="en" />);
    expect(line()?.textContent).toBe("Scope: x");
  });

  it("lives in a plain CardFooter and in ChartCard.footer", async () => {
    view = await mount(
      <>
        <Card>
          <CardBody>body</CardBody>
          <CardFooter>
            <SourceLine basis="卡片" />
          </CardFooter>
        </Card>
        <ChartCard title="t" testId="c" footer={<SourceLine basis="图表" asOf="2026-11-05" />}>
          <div />
        </ChartCard>
      </>,
    );
    const lines = [...view.host.querySelectorAll('[data-part="source-line"]')];
    expect(lines.map((el) => el.textContent)).toEqual(["口径：卡片", "口径：图表·2026-11-05"]);
    expect(byTestId(view.host, "c-footer").contains(lines[1] ?? null)).toBe(true);
  });
});
