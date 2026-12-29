import { expect, test, type Page } from "@playwright/test";

import { ALIGNMENT_VIEWPORTS, alignmentViewportOptions, collectAlignmentViolations, formatViolations, openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 车牌输入几何(陈列页 `#/plate-input`)。用户风险:省份格 + 输入框拼成的控件比同列普通输入框宽 / 高,
 * 发货单表头(7.5rem 窄列)挤歪一行、表格单元格里被裁、FieldStack 里撑高半高行。量真实排版:
 * - 整页巡检(form-grid-lines / field-row-align / control-text-truncated / table-cell-clipped-control 等)无违规;
 * - 1 列栅格与 7.5rem 栅格:车牌控件盒与同行普通输入框同宽同高、顶边一致;
 * - 表格格子(sm):控件在单元格内容盒内,高 24;
 * - FieldStack:车牌与同组数字框同为半高 16px,同列同宽;
 * - 值文字(普通 / 新能源车牌)在 7.5rem 列里不被截断;
 * - 触屏(phone-600,粗指针):整页巡检、与同行输入框同宽同高,省份面板每格 ≥ 44px 命中区且面板不出视口。
 * - 牵引车 + 挂车(组合车牌,至多 19 个字)在 7.5rem 列、表格格子 sm、FieldStack 2xs:显示态挂车收成「+挂」不被截断、完整车牌在
 *   title 与读屏名、控件盒与邻居同宽同高;聚焦后控件浮起加宽,牵引车与挂车一段(省份 + 输入框 + 挂 / 超 + ×)都可见、不出视口、
 *   上面没有别的节点盖住,邻居与所在格子一像素不动(排版不移),省份格照常可点;失焦收回。触屏同样量。
 * - 单块车牌在 7.5rem 列点「+挂车」:挂车一段在浮层里展开、可输入,排版不动;× 删掉后收回。
 */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** `data-test-id` 落在 antd 的 `<input>` 上:取它外层控件盒(前后缀根 / 数字框根)。 */
async function controlBox(page: Page, testId: string): Promise<Box> {
  return page.evaluate((id) => {
    const input = document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
    if (!input) throw new Error(`missing ${id}`);
    const root = input.closest<HTMLElement>(".ant-input-affix-wrapper, .ant-input-number") ?? input;
    const rect = root.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }, testId);
}

async function stackBoxes(page: Page, rowTestId: string): Promise<Box> {
  return page.evaluate((id) => {
    const row = document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
    const root = row?.querySelector<HTMLElement>(".ant-input-affix-wrapper, .ant-input-number");
    if (!root) throw new Error(`missing control in ${id}`);
    const rect = root.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }, rowTestId);
}

const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;

/** 牵引车 + 挂车所在的三处窄格子:控件 test id、同组邻居(比宽高)、量排版不动的容器。 */
const PAIRS = [
  { name: "7.5rem 栅格", plate: "plate-narrow-pair", neighbour: "plate-narrow-escort", cell: '[data-part="field"]', full: "京A00001/京A0001挂", shown: "A00001+挂", tractor: "A00001", trailer: "A0001" },
  { name: "表格格子 sm", plate: "plate-cell-c", neighbour: null, cell: "td", full: "京A00002京A0002挂", shown: "A00002+挂", tractor: "A00002", trailer: "A0002" },
  { name: "FieldStack 2xs", plate: "plate-stack-c-plate", neighbour: "plate-stack-c-freight", cell: '[data-part="field-stack-row"]', full: "京A00002京A0002挂", shown: "A00002+挂", tractor: "A00002", trailer: "A0002" },
] as const;

interface PairFacts {
  value: string;
  /** 挂车一段的输入框(编辑态才有)。 */
  trailer: string | null;
  trailerFits: boolean;
  title: string | null;
  label: string | null;
  display: string | null;
  fits: boolean;
  root: Box;
  cell: Box;
  neighbour: Box | null;
  /** 页面上所有其他控件盒(排版不动)。 */
  others: number[];
  /** 控件盒左右两端、竖直居中处最上层的节点都在控件里(没被兄弟 / 祖先裁掉或盖住)。 */
  onTop: boolean;
  viewport: number;
  floating: boolean;
}

/** FieldStack 行里 test id 落在行上,其余落在 `<input>` 上。 */
async function pairFacts(page: Page, plate: string, cellSelector: string, neighbour: string | null): Promise<PairFacts> {
  return page.evaluate(
    ([id, cellSel, other]) => {
      const pick = (testId: string) => {
        const node = document.querySelector<HTMLElement>(`[data-test-id="${testId}"]`);
        if (!node) throw new Error(`missing ${testId}`);
        return node.matches("input") ? (node as HTMLInputElement) : node.querySelector<HTMLInputElement>("input")!;
      };
      const boxOf = (el: Element) => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      };
      const input = pick(id!);
      const root = input.closest<HTMLElement>(".ant-input-affix-wrapper")!;
      const trailer = root.querySelector<HTMLInputElement>('[data-part="plate-trailer-input"]');
      const rect = root.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const onTop = [rect.left + 3, rect.right - 3].every((x) => root.contains(document.elementFromPoint(x, y)));
      const otherInput = other ? pick(other) : null;
      const otherRoot = otherInput ? (otherInput.closest<HTMLElement>(".ant-input-affix-wrapper, .ant-input-number") ?? otherInput) : null;
      const others = [...document.querySelectorAll<HTMLElement>(".ant-input-affix-wrapper, .ant-input-number, .ant-input:not(.ant-input-affix-wrapper input)")]
        .filter((el) => el !== root && !root.contains(el))
        .flatMap((el) => {
          const box = el.getBoundingClientRect();
          return [box.left, box.top, box.width, box.height];
        });
      return {
        value: input.value,
        trailer: trailer?.value ?? null,
        trailerFits: trailer ? trailer.scrollWidth <= trailer.clientWidth + 1 : true,
        title: input.getAttribute("title"),
        label: input.getAttribute("aria-label"),
        display: input.getAttribute("data-plate-display"),
        fits: input.scrollWidth <= input.clientWidth + 1,
        root: boxOf(root),
        cell: boxOf(input.closest(cellSel!)!),
        neighbour: otherRoot ? boxOf(otherRoot) : null,
        others,
        onTop,
        viewport: document.documentElement.clientWidth,
        floating: root.classList.contains("easy-plate-input-floating"),
      };
    },
    [plate, cellSelector, neighbour] as const,
  );
}

const sameBox = (a: Box, b: Box) => near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height);

async function inputOf(page: Page, plate: string) {
  const node = page.locator(`[data-test-id="${plate}"]`);
  return (await node.evaluate((el) => el.matches("input"))) ? node : node.locator("input");
}

/** 显示态 → 聚焦浮起 → 失焦收回,三处窄格子逐个量。 */
async function checkPairs(page: Page, pairs: readonly (typeof PAIRS)[number][] = PAIRS) {
  for (const pair of pairs) {
    // 先滚到可见处:聚焦本身不再引起滚动,量到的位移只来自控件。
    const input = await inputOf(page, pair.plate);
    await input.scrollIntoViewIfNeeded();
    const before = await pairFacts(page, pair.plate, pair.cell, pair.neighbour);
    expect(before.display, `${pair.name}:显示态收起`).toBe("compact");
    expect(before.value).toBe(pair.shown);
    expect(before.fits, `${pair.name}:收起写法不被截断`).toBe(true);
    expect(before.title).toBe(pair.full);
    expect(before.label ?? "", `${pair.name}:读屏名带完整车牌`).toContain(pair.full);
    expect(before.floating).toBe(false);
    expect(before.trailer, `${pair.name}:显示态没有挂车一段`).toBeNull();
    if (before.neighbour) {
      expect(near(before.root.width, before.neighbour.width), `${pair.name}:宽 ${before.root.width} vs 邻居 ${before.neighbour.width}`).toBe(true);
      expect(near(before.root.height, before.neighbour.height)).toBe(true);
    }
    expect(before.root.left).toBeGreaterThanOrEqual(before.cell.left - 0.5);
    expect(before.root.left + before.root.width).toBeLessThanOrEqual(before.cell.left + before.cell.width + 0.5);

    await input.focus();
    const open = await pairFacts(page, pair.plate, pair.cell, pair.neighbour);
    expect(open.value, `${pair.name}:聚焦后牵引车在主输入框`).toBe(pair.tractor);
    expect(open.trailer, `${pair.name}:挂车一段填好`).toBe(pair.trailer);
    expect(open.floating, `${pair.name}:浮起`).toBe(true);
    expect(open.fits, `${pair.name}:浮起后牵引车放得下`).toBe(true);
    expect(open.trailerFits, `${pair.name}:浮起后挂车放得下`).toBe(true);
    expect(open.root.width).toBeGreaterThan(before.root.width);
    expect(near(open.root.height, before.root.height), `${pair.name}:高不变`).toBe(true);
    expect(near(open.root.top, before.root.top)).toBe(true);
    expect(open.root.left).toBeGreaterThanOrEqual(0);
    expect(open.root.left + open.root.width).toBeLessThanOrEqual(open.viewport);
    expect(open.onTop, `${pair.name}:浮起的控件两端没被盖住 / 裁掉`).toBe(true);
    expect(sameBox(open.cell, before.cell), `${pair.name}:所在格子不动`).toBe(true);
    expect(open.others, `${pair.name}:页面其他控件不动`).toEqual(before.others);

    const trailerInput = page.locator(".easy-plate-input-floating [data-part='plate-trailer-input']");
    await trailerInput.focus();
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(pair.trailer.slice(-1));
    expect(await trailerInput.inputValue()).toBe(pair.trailer);
    expect((await pairFacts(page, pair.plate, pair.cell, pair.neighbour)).floating, `${pair.name}:焦点在挂车一段仍浮起`).toBe(true);

    await trailerInput.blur();
    const after = await pairFacts(page, pair.plate, pair.cell, pair.neighbour);
    expect(after.floating).toBe(false);
    expect(after.value).toBe(pair.shown);
    expect(sameBox(after.root, before.root), `${pair.name}:失焦收回原盒`).toBe(true);
  }
}

/** 浮起中:跟着原位滚动、省份格照常可点;只读 / 禁用一直是显示态。 */
async function checkPairEditing(page: Page) {
  const input = await inputOf(page, "plate-narrow-pair");
  await input.click();
  // 浮层跟着原位走:滚动后仍与占位顶边对齐。垫高页面,保证各视口都能滚动。
  await page.addStyleTag({ content: "[data-gallery-page] { padding-bottom: 100vh; }" });
  const rootTop = () => page.evaluate(() => document.querySelector('[data-test-id="plate-narrow-pair"]')!.closest(".ant-input-affix-wrapper")!.getBoundingClientRect().top);
  const before = await rootTop();
  await page.mouse.wheel(0, 60);
  await expect.poll(rootTop, "页面确实滚动了").toBeLessThan(before);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const root = document.querySelector('[data-test-id="plate-narrow-pair"]')!.closest(".ant-input-affix-wrapper")!;
        const holder = root.nextElementSibling;
        if (!holder?.matches('[data-part="plate-input-placeholder"]')) return "no placeholder";
        return Math.abs(root.getBoundingClientRect().top - holder.getBoundingClientRect().top) <= 0.5 ? "aligned" : "off";
      }),
    )
    .toBe("aligned");
  await page.locator('[data-test-id="plate-narrow-pair-province"]').click();
  await expect(page.locator('[data-test-id="plate-narrow-pair-provinces"]')).toBeVisible();
  await page.locator('[data-test-id="plate-narrow-pair-provinces"] [data-part="plate-province-option"]', { hasText: "沪" }).click();
  const picked = await pairFacts(page, "plate-narrow-pair", '[data-part="field"]', "plate-narrow-escort");
  expect(picked.floating).toBe(true);
  expect(picked.value).toBe("A00001");
  expect(picked.trailer).toBe("A0001");
  await expect(page.locator('[data-test-id="plate-narrow-pair-province"]')).toHaveText("沪");
  for (const id of ["plate-state-pair-readonly", "plate-state-pair-disabled"]) {
    const facts = await page.evaluate((testId) => {
      const el = document.querySelector<HTMLInputElement>(`[data-test-id="${testId}"]`)!;
      return { value: el.value, title: el.title, fits: el.scrollWidth <= el.clientWidth + 1 };
    }, id);
    expect(facts, id).toEqual({ value: "A00001+挂", title: "京A00001/京A0001挂", fits: true });
  }
  const readonly = page.locator('[data-test-id="plate-state-pair-readonly"]');
  await readonly.focus();
  expect(await readonly.inputValue(), "只读聚焦仍是显示态").toBe("A00001+挂");
}

/** 单块车牌(7.5rem 列)点「+挂车」:挂车一段在浮层里展开、可输入,邻居与格子不动;× 删掉后失焦收回原盒。 */
async function checkAddTrailer(page: Page) {
  const id = "plate-narrow-plate";
  await page.locator(`[data-test-id="${id}"]`).scrollIntoViewIfNeeded();
  const before = await pairFacts(page, id, '[data-part="field"]', "plate-narrow-driver");
  const input = page.locator(`[data-test-id="${id}"]`);
  await input.focus();
  const add = page.locator(`[data-test-id="${id}-add-trailer"]`);
  await expect(add).toBeVisible();
  await expect(add).toHaveAttribute("title", "添加挂车车牌");
  await add.click();
  const trailer = page.locator(`[data-test-id="${id}-trailer"]`);
  await expect(trailer).toBeFocused();
  await expect(page.locator(`[data-test-id="${id}-trailer-province"]`)).toHaveText("京");
  await page.keyboard.type("A1001");
  const open = await pairFacts(page, id, '[data-part="field"]', "plate-narrow-driver");
  expect(open.trailer).toBe("A1001");
  expect(open.floating, "挂车一段展开后浮起").toBe(true);
  expect(open.fits && open.trailerFits, "牵引车与挂车都放得下").toBe(true);
  expect(near(open.root.height, before.root.height)).toBe(true);
  expect(open.root.left + open.root.width).toBeLessThanOrEqual(open.viewport);
  expect(open.onTop).toBe(true);
  expect(sameBox(open.cell, before.cell), "所在格子不动").toBe(true);
  expect(open.others, "页面其他控件不动").toEqual(before.others);
  await page.locator(`[data-test-id="${id}-trailer-remove"]`).click();
  await expect(input).toBeFocused();
  await expect(trailer).toHaveCount(0);
  await input.blur();
  const after = await pairFacts(page, id, '[data-part="field"]', "plate-narrow-driver");
  expect(after.floating).toBe(false);
  expect(after.value).toBe(before.value);
  expect(sameBox(after.root, before.root), "失焦收回原盒").toBe(true);
}

for (const viewport of ALIGNMENT_VIEWPORTS.filter((item) => item.name === "desktop-1440" || item.name === "desktop-1024")) {
  test.describe(`plate input geometry @ ${viewport.name}`, () => {
    test.use(alignmentViewportOptions(viewport));

    test("page audits clean", async ({ page }) => {
      await openStable(page, "plate-input");
      const violations = await collectAlignmentViolations(page, { audits: "full" });
      expect(violations, formatViolations({ route: "#/plate-input", viewport: viewport.name }, violations)).toEqual([]);
    });

    test("form grids: plate box = neighbouring input box", async ({ page }) => {
      await openStable(page, "plate-input");
      const driver = await controlBox(page, "plate-form-driver");
      const plate = await controlBox(page, "plate-form-plate");
      expect(near(plate.width, driver.width), `1 列:车牌 ${plate.width} vs 司机 ${driver.width}`).toBe(true);
      expect(near(plate.height, driver.height)).toBe(true);
      const narrowDriver = await controlBox(page, "plate-narrow-driver");
      const narrowPlate = await controlBox(page, "plate-narrow-plate");
      const freight = await controlBox(page, "plate-narrow-freight");
      expect(near(narrowPlate.width, narrowDriver.width), `7.5rem:车牌 ${narrowPlate.width} vs 司机 ${narrowDriver.width}`).toBe(true);
      expect(near(narrowPlate.height, narrowDriver.height)).toBe(true);
      expect(near(narrowPlate.height, freight.height)).toBe(true);
      expect(near(narrowPlate.top, narrowDriver.top), "车牌与司机同一行顶边一致").toBe(true);
      // 新能源 8 个字在 7.5rem 列里放得下。
      const fits = await page.evaluate(() => {
        const input = document.querySelector<HTMLInputElement>('[data-test-id="plate-narrow-plate"]')!;
        return input.scrollWidth <= input.clientWidth + 1;
      });
      expect(fits).toBe(true);
    });

    test("table cell (sm) and FieldStack (2xs)", async ({ page }) => {
      await openStable(page, "plate-input");
      const cell = await page.evaluate(() => {
        const input = document.querySelector<HTMLElement>('[data-test-id="plate-cell-a"]')!;
        const root = input.closest<HTMLElement>(".ant-input-affix-wrapper")!.getBoundingClientRect();
        const td = input.closest("td")!;
        const style = getComputedStyle(td);
        const box = td.getBoundingClientRect();
        return {
          height: root.height,
          left: root.left - (box.left + Number.parseFloat(style.paddingLeft)),
          right: box.right - Number.parseFloat(style.paddingRight) - root.right,
        };
      });
      expect(cell.height).toBe(24);
      expect(cell.left).toBeGreaterThanOrEqual(-0.5);
      expect(cell.right).toBeGreaterThanOrEqual(-0.5);
      const plate = await stackBoxes(page, "plate-stack-a-plate");
      const freight = await stackBoxes(page, "plate-stack-a-freight");
      expect(plate.height).toBe(16);
      expect(freight.height).toBe(16);
      expect(near(plate.left, freight.left)).toBe(true);
      expect(near(plate.width, freight.width)).toBe(true);
    });

    test("tractor + trailer in narrow places: compact display, floats when focused without moving the layout", async ({ page }) => {
      await openStable(page, "plate-input");
      await checkPairs(page);
    });

    test("tractor + trailer: the province cell still works while floating; read-only / disabled stay compact", async ({ page }) => {
      await openStable(page, "plate-input");
      await checkPairEditing(page);
    });

    test("single plate: +挂车 opens the trailer segment in the floating box without moving the layout", async ({ page }) => {
      await openStable(page, "plate-input");
      await checkAddTrailer(page);
    });
  });
}

const TOUCH = ALIGNMENT_VIEWPORTS.find((item) => item.name === "phone-600");

test.describe(`plate input geometry @ ${TOUCH?.name ?? "phone-600"} (touch)`, () => {
  test.skip(!TOUCH, "phone-600 viewport missing from ALIGNMENT_VIEWPORTS");
  if (TOUCH) test.use(alignmentViewportOptions(TOUCH));

  test("page audits clean; plate box = neighbouring input box", async ({ page }) => {
    await openStable(page, "plate-input");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const violations = await collectAlignmentViolations(page, { audits: TOUCH?.audits ?? "core" });
    expect(violations, formatViolations({ route: "#/plate-input", viewport: TOUCH?.name ?? "phone-600" }, violations)).toEqual([]);
    const driver = await controlBox(page, "plate-form-driver");
    const plate = await controlBox(page, "plate-form-plate");
    expect(near(plate.width, driver.width), `触屏 1 列:车牌 ${plate.width} vs 司机 ${driver.width}`).toBe(true);
    expect(near(plate.height, driver.height)).toBe(true);
  });

  test("tractor + trailer: compact display and in-place float on touch", async ({ page }) => {
    await openStable(page, "plate-input");
    // 手机宽度下表格成卡片、格子够宽,不收起;窄处是 7.5rem 栅格。
    await checkPairs(page, PAIRS.filter((pair) => pair.plate === "plate-narrow-pair"));
  });

  test("single plate: +挂车 opens the trailer segment in place on touch", async ({ page }) => {
    await openStable(page, "plate-input");
    await checkAddTrailer(page);
  });

  test("province cells are >= 44px hit targets and the panel stays inside the viewport", async ({ page }) => {
    await openStable(page, "plate-input");
    await page.locator('[data-test-id="plate-form-empty-province"]').click();
    const panel = page.locator('[data-test-id="plate-form-empty-provinces"]');
    await expect(panel).toBeVisible();
    const sizes = await page.evaluate(() => {
      const cells = [...document.querySelectorAll<HTMLElement>('[data-test-id="plate-form-empty-provinces"] [data-part="plate-province-option"]')];
      const panelRect = document.querySelector<HTMLElement>('[data-test-id="plate-form-empty-provinces"]')!.getBoundingClientRect();
      return {
        count: cells.length,
        minWidth: Math.min(...cells.map((cell) => cell.getBoundingClientRect().width)),
        minHeight: Math.min(...cells.map((cell) => cell.getBoundingClientRect().height)),
        left: panelRect.left,
        right: panelRect.right,
        viewport: window.innerWidth,
      };
    });
    expect(sizes.count).toBe(31);
    expect(sizes.minWidth).toBeGreaterThanOrEqual(44);
    expect(sizes.minHeight).toBeGreaterThanOrEqual(44);
    expect(sizes.left).toBeGreaterThanOrEqual(0);
    expect(sizes.right).toBeLessThanOrEqual(sizes.viewport);
  });
});
