import { defineConfig } from "@playwright/test";

/**
 * 陈列站浏览器回归。webServer 本机先 `pnpm build` 再 `vite preview`(CI 只预览,构建由前序步骤完成);
 * 非 CI 时 5177 上已有的服务(如 `pnpm dev`)会被直接复用。
 *
 * - alignment:几何巡检(卡片行 / 列表 / 分栏 / 横向滚动),任何违规即失败;
 * - visual:整页截图比对,基线在 tests/__screenshots__/<platform>/,字体随系统而变,只在本机跑。
 */
const BASE_URL = "http://127.0.0.1:5177";
const PREVIEW = "pnpm preview --port 5177 --strictPort --host 127.0.0.1";

export default defineConfig({
  testDir: "tests",
  snapshotPathTemplate: "{testDir}/__screenshots__/{platform}/{arg}{ext}",
  // 本机门禁可用 GALLERY_PW_WORKERS 提高并行(CI 缺省 4)。
  workers: Number(process.env.GALLERY_PW_WORKERS) || 4,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    deviceScaleFactor: 1,
    // 关掉入场动画(StatGrid 的错峰上浮等),量到的位置与截图才稳定。
    contextOptions: { reducedMotion: "reduce" },
  },
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled" },
  },
  webServer: {
    // 本机先构建再预览,避免测到旧 dist;CI 前序步骤已构建,只起预览。
    command: process.env.CI ? PREVIEW : `pnpm build && ${PREVIEW}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    // layers.spec 量级联层效果、motion.spec 量动效策略(不重挂 / 无布局偏移 / 不重放入场)、page-header-layout / card-header-layout 量真实排版,同属 CI 必跑的几何/样式门禁。
    { name: "alignment", testMatch: /(alignment|layers|motion|page-header-layout|card-header-layout|designer-workspace)\.spec\.ts$/ },
    { name: "visual", testMatch: /visual\.spec\.ts$/ },
    // 钉钉 UA × 360–414 × 触屏高 DPR:关键页几何 + 44px 命中区 + 视口截图;基线同 visual,只在本机生成。
    { name: "dingtalk", testMatch: /dingtalk-ua\.spec\.ts$/ },
    // 编码底纹鲁棒性矩阵(截图 × 缩放 / JPEG / 裁剪 × 浅深 × DPR),页内解码较慢,单独一组按需跑。
    { name: "watermark", testMatch: /watermark-lab\.spec\.ts$/ },
  ],
});
