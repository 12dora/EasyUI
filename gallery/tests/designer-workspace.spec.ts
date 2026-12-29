import { expect, test } from "@playwright/test";

import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

/**
 * DesignerWorkspace 预览往返(陈列页 `#/designer`「全屏设计器」)。
 *
 * 用户风险:切到预览再「继续编辑」,画布滚回顶部、属性分组的展开状态丢失(三栏被 display:none 时有的引擎清零 scrollTop)。
 * 演示画布不溢出,测试里临时塞一个 2400px 探针撑出滚动;断言回到三栏后 scrollTop 不变、「高级」分组仍展开。
 */

const ROOT = '[data-part="designer-workspace"]';
const tid = (id: string) => `[data-test-id="${id}"]`;

test.use({ viewport: { width: 1440, height: 900 } });

test("预览往返:画布滚动位置与属性分组展开状态保留", async ({ page }) => {
  await openStable(page, "designer");
  await page.locator(tid("designer-open-button")).click();
  const preview = page.locator(tid("designer-demo-preview"));
  await expect(preview).toBeVisible();
  const canvas = page.locator(tid("designer-demo-canvas"));
  await expect(canvas).toBeVisible();

  const advanced = page.locator(tid("designer-demo-advanced-toggle"));
  await advanced.click();
  await expect(advanced).toHaveAttribute("aria-expanded", "true");

  await canvas.evaluate((el) => {
    const probe = document.createElement("div");
    probe.setAttribute("data-test-id", "designer-scroll-probe");
    probe.style.height = "2400px";
    el.appendChild(probe);
  });
  const before = await canvas.evaluate((el) => {
    el.scrollTop = 800;
    return el.scrollTop;
  });
  expect(before).toBeGreaterThan(400);

  await preview.click();
  await expect(page.locator(ROOT)).toHaveAttribute("data-mode", "view");
  await expect(page.locator(tid("designer-demo-view"))).toBeVisible();
  await expect(page.locator(tid("designer-demo-panes"))).toHaveAttribute("inert", "");
  // Chromium 跨 display:none 也会保留 scrollTop,只看往返测不出旧实现;预览期间画布必须仍有盒子且偏移不变(旧实现为 [0, 0])
  const during = await canvas.evaluate((el) => [el.getClientRects().length, el.scrollTop]);
  expect(during[0]).toBeGreaterThan(0);
  expect(during[1]).toBe(before);

  await preview.click();
  await expect(page.locator(ROOT)).toHaveAttribute("data-mode", "panes");
  await expect(canvas).toBeVisible();
  await settle(page);

  expect(await canvas.evaluate((el) => el.scrollTop)).toBe(before);
  await expect(advanced).toHaveAttribute("aria-expanded", "true");
});
