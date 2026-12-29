import { expect, test, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 公司日历版式:月卡按容器宽度分列(宽处放假安排在右侧,窄处排到年历上方、列数变少),同一行月卡等高、
 * 日期落在同一条线上,连放的假期底色首尾相接,节日名与角标不出月卡,页面不横向滚动。
 */
const ROOT = '[data-test-id="enterprise-calendar-readonly-demo"]';

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

async function boxes(page: Page, selector: string): Promise<Box[]> {
  return page.locator(`${ROOT} ${selector}`).evaluateAll((elements) =>
    elements.map((element) => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    }),
  );
}

const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
const columnsOf = (cards: Box[]) => cards.filter((card) => Math.abs(card.top - cards[0]!.top) < 1).length;

for (const { width, beside } of [
  { width: 1600, beside: true },
  { width: 900, beside: false },
]) {
  test(`company calendar layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openStable(page, "enterprise-calendar");
    const cards = await boxes(page, '[data-part="calendar-month"]');
    expect(cards).toHaveLength(12);
    const columns = columnsOf(cards);
    expect(columns).toBeGreaterThanOrEqual(2);
    expect(columns).toBeLessThanOrEqual(4);
    expect(spread(cards.map((card) => card.height)), "month cards share one height").toBeLessThanOrEqual(1);
    for (let row = 0; row < cards.length; row += columns) {
      expect(spread(cards.slice(row, row + columns).map((card) => card.top))).toBeLessThanOrEqual(1);
    }

    const [list] = await boxes(page, '[data-part="calendar-holidays"]');
    if (beside) {
      expect(list!.left, "holiday list sits right of the months").toBeGreaterThanOrEqual(Math.max(...cards.map((card) => card.right)));
    } else {
      expect(list!.bottom, "holiday list sits above the months").toBeLessThanOrEqual(cards[0]!.top);
    }

    // 春节长假:跨两周行,同一行里的格子首尾相接。
    const spring = await Promise.all(["21", "22", "23", "24"].map(async (day) => (await boxes(page, `[data-date="2026-02-${day}"]`))[0]!));
    expect(Math.abs(spring[1]!.left - spring[0]!.right)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(spring[3]!.left - spring[2]!.right)).toBeLessThanOrEqual(0.5);
    expect(spring[2]!.top).toBeGreaterThan(spring[0]!.top);

    const overflow = await page.locator(`${ROOT} [data-part="calendar-month"]`).evaluateAll((elements) =>
      elements.flatMap((card) => {
        const frame = card.getBoundingClientRect();
        return Array.from(card.querySelectorAll('[data-part="calendar-holiday-name"], [data-part="calendar-day-mark"]'))
          .map((item) => item.getBoundingClientRect())
          .filter((box) => box.left < frame.left - 0.5 || box.right > frame.right + 0.5);
      }),
    );
    expect(overflow, "names and marks stay inside their card").toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
