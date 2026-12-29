// @vitest-environment happy-dom
/**
 * 用户风险(0.104):一排小块里有按钮的块比没按钮的块高、或标题 / 状态 / 动作三格错位,同一排高低不齐。
 * 这里核对 `TileGrid` / `Tile` 的结构契约:三格固定(没有动作 / 状态也照样留格)、三格的行高都取紧凑行高变量、
 * 网格按最窄块宽自动分列、同行拉伸、块认 subgrid 对齐;以及紧凑行高变量与 `CONTROL.heightXS` / xs 行内链接按钮 / theme.css 同值。
 * 真实布局(同一行块高相差 ≤ 1px)由几何审计 `tile-grid-equal-height` 在陈列站与宿主巡检里量。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CONTROL_CLASS } from "../control-class-tokens";
import { COMPACT_ROW_PX, COMPACT_ROW_VAR, CONTROL } from "../control-size-tokens";
import { Badge } from "./badge";
import { Button } from "./button";
import { Tile, TileGrid } from "./tile-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const slots = (tile: Element) => ["tile-title", "tile-status", "tile-action"].map((part) => tile.querySelector(`[data-part="${part}"]`));

describe("TileGrid / Tile", () => {
  it("renders the grid root and tiles with the data-part hooks the geometry audit discovers", async () => {
    view = await mount(
      <TileGrid testId="grid">
        <Tile testId="a" title="回单" status="已传" action={<Button variant="link" size="xs">追加</Button>} />
        <Tile testId="b" title="回签数量" status="未录" />
      </TileGrid>,
    );
    const grid = byTestId(view.host, "grid");
    expect(grid.getAttribute("data-part")).toBe("tile-grid");
    expect(Array.from(grid.children).map((child) => child.getAttribute("data-part"))).toEqual(["tile", "tile"]);
    expect(byTestId(view.host, "a").getAttribute("data-part")).toBe("tile");
  });

  it("is a list of items for assistive tech: root role=list, every tile role=listitem", async () => {
    view = await mount(
      <TileGrid testId="grid">
        <Tile testId="a" title="回单" />
        <Tile testId="b" title="箱单" />
      </TileGrid>,
    );
    expect(byTestId(view.host, "grid").getAttribute("role")).toBe("list");
    expect(Array.from(byTestId(view.host, "grid").children).map((child) => child.getAttribute("role"))).toEqual(["listitem", "listitem"]);
  });

  it("every tile has the three slots in order title / status / action, also when status or action is not given", async () => {
    view = await mount(
      <TileGrid>
        <Tile testId="full" title="回单" status="已传" action={<Button variant="link" size="xs">追加</Button>} />
        <Tile testId="bare" title="回签数量" />
      </TileGrid>,
    );
    for (const id of ["full", "bare"]) {
      const tile = byTestId(view.host, id);
      expect(Array.from(tile.children).map((child) => child.getAttribute("data-part"))).toEqual(["tile-title", "tile-status", "tile-action"]);
    }
    const [title, status, action] = slots(byTestId(view.host, "bare"));
    expect(title?.textContent).toBe("回签数量");
    expect(status?.textContent).toBe("");
    expect(action?.textContent).toBe("");
    expect(slots(byTestId(view.host, "full")).map((slot) => slot?.textContent)).toEqual(["回单", "已传", "追加"]);
    // 读屏 / 文字顺序:标题、状态、动作
    expect(byTestId(view.host, "full").textContent).toBe("回单已传追加");
  });

  it("each slot reserves the compact row height (variable, with the 24px fallback) and centres its content, so an empty action slot does not collapse", async () => {
    view = await mount(
      <TileGrid>
        <Tile testId="t" title="回单" status={<Badge>已传</Badge>} />
      </TileGrid>,
    );
    for (const slot of slots(byTestId(view.host, "t"))) {
      const classes = Array.from((slot as HTMLElement).classList);
      expect(classes).toContain("min-h-[var(--ui-compact-row-h,1.5rem)]");
      expect(classes).toContain("leading-[var(--ui-compact-row-h,1.5rem)]");
      expect(classes).toContain("items-center");
    }
    expect(Array.from((slots(byTestId(view.host, "t"))[2] as HTMLElement).classList)).toContain("mt-auto");
  });

  it("the tile spans three row tracks via subgrid where supported (slots line up across a row), falling back to a column flex that keeps the action slot at the bottom", async () => {
    view = await mount(
      <TileGrid>
        <Tile testId="t" title="回单" />
      </TileGrid>,
    );
    const classes = Array.from(byTestId(view.host, "t").classList);
    expect(classes).toEqual(expect.arrayContaining(["flex", "flex-col", "min-w-0"]));
    expect(classes).toContain("supports-[grid-template-rows:subgrid]:row-span-3");
    expect(classes).toContain("supports-[grid-template-rows:subgrid]:grid-rows-subgrid");
  });

  it("the grid auto-fits columns on a minimum tile width (default 10rem, overridable) and stretches tiles in a row", async () => {
    view = await mount(
      <>
        <TileGrid testId="default">
          <Tile title="回单" />
        </TileGrid>
        <TileGrid testId="narrow" minTileWidth="7rem" className="custom">
          <Tile title="回单" />
        </TileGrid>
      </>,
    );
    const plain = byTestId(view.host, "default");
    expect(Array.from(plain.classList).join(" ")).toContain("grid-cols-[repeat(auto-fit,minmax(min(100%,var(--eui-tile-min,10rem)),1fr))]");
    expect(plain.style.getPropertyValue("--eui-tile-min")).toBe("");
    expect(plain.className).not.toContain("items-start");
    const narrow = byTestId(view.host, "narrow");
    expect(narrow.style.getPropertyValue("--eui-tile-min")).toBe("7rem");
    expect(narrow.classList.contains("custom")).toBe(true);
  });
});

describe("compact row height token", () => {
  const theme = () => readFileSync(join(__dirname, "../theme.css"), "utf8");

  it("one value everywhere: theme.css 1.5rem = CONTROL.heightXS (24px) = COMPACT_ROW_PX, and the xs box class (CONTROL_CLASS.heightXS) reads the variable", () => {
    expect(COMPACT_ROW_VAR).toBe("--ui-compact-row-h");
    expect(theme()).toContain(`${COMPACT_ROW_VAR}: ${COMPACT_ROW_PX / 16}rem;`);
    expect(COMPACT_ROW_PX).toBe(CONTROL.heightXS);
    expect(COMPACT_ROW_PX).toBe(24);
    expect(CONTROL_CLASS.heightXS).toBe(`h-[var(${COMPACT_ROW_VAR},${COMPACT_ROW_PX / 16}rem)]`);
  });

  it("is defined once, outside the density spacing blocks (it is control geometry, not density)", () => {
    const text = theme();
    expect(text.split(`${COMPACT_ROW_VAR}:`)).toHaveLength(2);
    const defined = text.indexOf(`${COMPACT_ROW_VAR}:`);
    const densityBlocks = [...text.matchAll(/:root\[data-ui-density="[a-z]+"\] \{[^}]*\}/g)];
    expect(densityBlocks.length).toBeGreaterThan(0);
    for (const block of densityBlocks) expect(block[0]).not.toContain(COMPACT_ROW_VAR);
    expect(defined).toBeGreaterThan(0);
  });
});
