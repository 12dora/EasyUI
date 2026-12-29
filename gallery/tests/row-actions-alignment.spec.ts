import { expect, test, type Page } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 操作列几何:从右数第 k 个动作在各行左右边相同;相邻动作的文字间距(两边都占满列宽时)12–14px;点击区高 ≥ 24px;
 * 表头标题对着动作块的中线;进行中不改变任何一列;虚拟表滚进更宽的行后仍对齐、不出格。
 */

interface Span {
  left: number;
  right: number;
  height: number;
  text: { left: number; right: number };
}

/** 各行动作盒(从右数),没有动作的行为空;`header` = 表头标题文字的中线。 */
async function readTable(page: Page, testId: string): Promise<{ rows: Span[][]; cells: Array<{ left: number; right: number }>; header: number }> {
  return page.evaluate((id) => {
    const root = document.querySelector<HTMLElement>(`[data-test-id="${id}"]`)!;
    const textOf = (node: Element) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      return { left: rect.left, right: rect.right };
    };
    const cells = [...root.querySelectorAll<HTMLElement>('[data-cell="actions"]')];
    const title = [...root.querySelectorAll("th")].at(-1)!;
    const head = textOf(title);
    return {
      header: (head.left + head.right) / 2,
      cells: cells.map((cell) => ({ left: cell.getBoundingClientRect().left, right: cell.getBoundingClientRect().right })),
      rows: cells.map((cell) =>
        [...cell.querySelectorAll<HTMLElement>("button, a")].reverse().map((node) => {
          const rect = node.getBoundingClientRect();
          return { left: rect.left, right: rect.right, height: rect.height, text: textOf(node.querySelector('[data-part="button-label"]') ?? node) };
        }),
      ),
    };
  }, testId);
}

function expectAligned(rows: Span[][]) {
  const reference: Span[] = [];
  for (const row of rows) {
    row.forEach((span, slot) => {
      const first = (reference[slot] ??= span);
      expect(Math.abs(span.left - first.left), `第 ${slot + 1} 列左边`).toBeLessThan(0.5);
      expect(Math.abs(span.right - first.right), `第 ${slot + 1} 列右边`).toBeLessThan(0.5);
      expect(span.height).toBeGreaterThanOrEqual(24);
    });
  }
  return reference;
}

for (const width of [1440, 760]) {
  test(`各行动作按列对齐,表头居中 @ ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openStable(page, "client-table");
    const { rows, header } = await readTable(page, "docs-actions");
    expect(rows.map((row) => row.length)).toEqual([3, 2, 1, 1, 4, 0]);
    const tracks = expectAligned(rows);
    expect(Math.abs((tracks.at(-1)!.left + tracks[0].right) / 2 - header)).toBeLessThan(1);
  });
}

test("等宽的相邻动作文字间距 12–14px", async ({ page }) => {
  await openStable(page, "client-table");
  const { rows } = await readTable(page, "docs-actions");
  // 「上传」「生成」在第 3、第 2 列,两列都只有两字动作。
  const [, second, third] = rows[0];
  const gap = second.text.left - third.text.right;
  expect(gap).toBeGreaterThanOrEqual(12);
  expect(gap).toBeLessThanOrEqual(15);
});

test("进行中不移动任何动作", async ({ page }) => {
  await openStable(page, "client-table");
  const before = await readTable(page, "docs-actions");
  await page.locator('[data-test-id="doc-actions-busy"]').click();
  await expect(page.locator('[data-test-id="d1-生成"]')).toHaveAttribute("aria-busy", "true");
  const after = await readTable(page, "docs-actions");
  after.rows.forEach((row, index) => row.forEach((span, slot) => expect(Math.abs(span.left - before.rows[index][slot].left)).toBeLessThan(0.5)));
});

test("虚拟表滚进更宽的行:仍对齐、不出格", async ({ page }) => {
  await openStable(page, "client-table");
  const holder = page.locator('[data-test-id="docs-actions-virtual"] .ant-table-tbody-virtual-holder');
  await holder.scrollIntoViewIfNeeded();
  await holder.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
  await expect(page.locator('[data-test-id="docs-actions-virtual"]').getByRole("button", { name: "生成单据" }).first()).toBeVisible();
  const { rows, cells } = await readTable(page, "docs-actions-virtual");
  expectAligned(rows);
  rows.forEach((row, index) =>
    row.forEach((span) => {
      expect(span.left).toBeGreaterThanOrEqual(cells[index].left);
      expect(span.right).toBeLessThanOrEqual(cells[index].right + 0.5);
    }),
  );
});
