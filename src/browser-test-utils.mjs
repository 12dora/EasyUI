/**
 * 真实浏览器量几何的行为用例共用:happy-dom 不排版,溢出 / 省略 / 高度这类断言要用 Chromium 量一次。
 * 库本身不依赖 `@playwright/test`;它装在陈列站(gallery/package.json,与 alignment 巡检同一份),
 * 这里从陈列站解析,浏览器二进制也是同一份。只给 `*.behavior.test.tsx` 用,不进发布包(test-utils 命名)。
 * 纯 ES 模块 + 手写 `browser-test-utils.d.mts`:库源码的类型检查不引入 Node 类型。
 */
import { createRequire } from "node:module";

function loadChromium() {
  const requireFromGallery = createRequire(new URL("../gallery/package.json", import.meta.url));
  try {
    return requireFromGallery("@playwright/test").chromium;
  } catch (error) {
    throw new Error("浏览器几何用例需要陈列站的 @playwright/test:先在 gallery/ 下安装依赖(pnpm install)。", { cause: error });
  }
}

/**
 * 在给定视口(默认手机 360×640)打开一页 `html`,把页面交给 `measure` 量完即关浏览器。
 * 浏览器在 finally 里关闭,断言失败也不留进程。
 */
export async function measureInBrowser(html, measure, viewport = { width: 360, height: 640 }) {
  const browser = await loadChromium().launch({ headless: true, args: ["--single-process", "--no-zygote"] });
  try {
    const page = await browser.newPage({ viewport });
    await page.setContent(html);
    return await measure(page);
  } finally {
    await browser.close();
  }
}
