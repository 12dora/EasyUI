import { expect, test } from "@playwright/test";

/**
 * 分包抓取被掐断(主机网络配置变化时 Chromium 报 `ERR_NETWORK_CHANGED`)不能让陈列页永远出不来:
 * 浏览器把失败的模块抓取记在模块表里,重 import 无用;陈列站收到 `vite:preloadError` 后整页重载一次(见 src/main.tsx)。
 * 这里把页面分包与按需加载的标题带动作槽各掐断一次,页面与真动作按钮都要出来;巡检全量里偶发的「页面一直没出来」就是这条路径。
 */
test("aborted page chunk and lazy part recover by one reload", async ({ page }) => {
  const aborted = new Set<string>();
  // 页面分包 card-<8 位哈希>.js 与按需加载的可折叠卡片分包 card-collapsible-<哈希>.js(哈希里可能有 - / _)
  await page.route(/\/assets\/card-(collapsible-)?[A-Za-z0-9_-]{8}\.js$/, async (route) => {
    const name = new URL(route.request().url()).pathname;
    if (aborted.has(name)) return route.continue();
    aborted.add(name);
    return route.abort("internetdisconnected");
  });
  await page.goto("/#/card");
  await page.locator("[data-gallery-page='card']").waitFor({ state: "attached", timeout: 20_000 });
  await expect(page.locator("[data-test-id='card-approval-applied-toggle']")).toBeAttached({ timeout: 20_000 });
  await expect.poll(() => aborted.size, { timeout: 20_000 }).toBe(2);
  await expect(page.locator("[data-gallery-load-failed]")).toHaveCount(0);
});
