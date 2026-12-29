import { expect, test, type Locator } from "@playwright/test";

import { openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 整卡可点(拉伸链接)的层叠在真实浏览器里成立:标题 `::after` 铺满整张卡,
 * 页脚 / 头部操作 / CardAction 里的链接与按钮必须叠在拉伸层之上 —— 在它们中心点
 * `elementFromPoint` 命中的是它们自己(或其后代),而卡片空白处命中的是标题目标。
 */

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await openStable(page, "card");
});

/** 元素中心点上最顶层的元素是否就是它自己(或其后代)。 */
function hitsSelf(target: Locator): Promise<boolean> {
  return target.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return top !== null && (top === el || el.contains(top));
  });
}

test("card footer link sits above the stretched layer", async ({ page }) => {
  const card = page.locator('[data-test-id="card-clickable-rule"]');
  const footerLink = card.getByRole("link", { name: "版本历史" });
  await footerLink.scrollIntoViewIfNeeded();
  expect(await hitsSelf(footerLink)).toBe(true);
});

test("header action and CardAction link sit above the stretched layer", async ({ page }) => {
  const rule = page.locator('[data-test-id="card-clickable-rule"]');
  const course = page.locator('[data-test-id="card-clickable-course"]');
  const copy = rule.getByRole("button", { name: "复制" });
  const outline = course.getByRole("link", { name: "查看大纲" });
  await copy.scrollIntoViewIfNeeded();
  expect(await hitsSelf(copy)).toBe(true);
  expect(await hitsSelf(outline)).toBe(true);
});

test("card blank area hits the stretched title target", async ({ page }) => {
  const card = page.locator('[data-test-id="card-clickable-rule"]');
  await card.scrollIntoViewIfNeeded();
  const hitTitle = await card.evaluate((el) => {
    const body = el.querySelector("p");
    if (!body) return false;
    const rect = body.getBoundingClientRect();
    // 正文段落右侧留白处(段落本身不在操作层,点击应落到拉伸层)。
    const top = document.elementFromPoint(rect.right - 4, rect.top + rect.height / 2);
    return Boolean(top?.closest("[data-part=card-title-link]"));
  });
  expect(hitTitle).toBe(true);
});
