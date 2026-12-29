#!/usr/bin/env node
/**
 * Generate README screenshots into docs/images/.
 * Expects gallery/dist to already exist (does not build).
 * Reuses a preview server on 127.0.0.1:5177 if running, or starts and stops vite preview itself.
 */
import { spawn } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import { openStable, settle } from "@easy-enterprise/ui/testing/playwright";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const GALLERY_DIR = path.resolve(SCRIPT_DIR, "..");
const REPO_ROOT = path.resolve(GALLERY_DIR, "..");
const OUT_DIR = path.join(REPO_ROOT, "docs", "images");

const HOST = "127.0.0.1";
const PORT = 5177;
const BASE_URL = `http://${HOST}:${PORT}`;
const MAX_BYTES = 450 * 1024;
const CROP_PAD = 16;

const require = createRequire(import.meta.url);

function loadSharp() {
  try {
    return require(path.join(REPO_ROOT, "node_modules", "sharp"));
  } catch {
    return null;
  }
}

async function isPortReady() {
  try {
    const res = await fetch(BASE_URL, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForPort(timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortReady()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`vite preview did not respond on ${BASE_URL} within ${timeoutMs}ms`);
}

async function waitForPortClosed(timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await isPortReady())) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function killGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // Process group already exited.
  }
}

async function ensurePreviewServer() {
  if (await isPortReady()) {
    return { started: false, stop: async () => undefined };
  }
  const viteBin = path.join(GALLERY_DIR, "node_modules", ".bin", "vite");
  const child = spawn(viteBin, ["preview", "--port", String(PORT), "--strictPort", "--host", HOST], {
    cwd: GALLERY_DIR,
    detached: true,
    stdio: "ignore",
  });
  const stop = async () => {
    if (child.pid && child.exitCode === null) {
      killGroup(child.pid, "SIGTERM");
      await waitForPortClosed(3000);
      if (child.exitCode === null) killGroup(child.pid, "SIGKILL");
      await waitForPortClosed(2000);
    }
  };
  try {
    await waitForPort();
  } catch (err) {
    await stop();
    throw err;
  }
  return { started: true, stop };
}

/** Optimize PNG: try lossless max compression first; quantize only if above MAX_BYTES. */
async function savePng(sharp, filename, rawBuffer) {
  const outPath = path.join(OUT_DIR, filename);
  if (!sharp) {
    writeFileSync(outPath, rawBuffer);
    return statSync(outPath).size;
  }
  let buf = await sharp(rawBuffer).png({ compressionLevel: 9, effort: 10 }).toBuffer();
  if (buf.length > MAX_BYTES) {
    buf = await sharp(rawBuffer).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10 }).toBuffer();
  }
  writeFileSync(outPath, buf);
  return buf.length;
}

async function waitForCharts(page) {
  await page.waitForFunction(() => {
    const svgs = Array.from(document.querySelectorAll('[data-part="chart-card"] svg'));
    return svgs.every((svg) => {
      const rect = svg.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
  });
}

async function openShotPage(browser, { route, width, height }) {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await openStable(page, route);
  await waitForCharts(page);
  await settle(page);
  return { context, page };
}

function clampClip(box, pad, maxWidth, maxHeight) {
  const x = Math.max(0, Math.floor(box.x - pad));
  const y = Math.max(0, Math.floor(box.y - pad));
  const right = Math.min(maxWidth, Math.ceil(box.x + box.width + pad));
  const bottom = Math.min(maxHeight, Math.ceil(box.y + box.height + pad));
  return { x, y, width: right - x, height: bottom - y };
}

async function unionBox(page, selectors) {
  const boxes = [];
  for (const selector of selectors) {
    const loc = page.locator(selector).first();
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (!box) throw new Error(`Missing element for screenshot: ${selector}`);
    boxes.push(box);
  }
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

async function expandViewportIfNeeded(page, selectors, width, pad) {
  const box = await unionBox(page, selectors);
  const needHeight = Math.ceil(box.y + box.height + pad + 40);
  const current = page.viewportSize();
  if (current && needHeight > current.height) {
    await page.setViewportSize({ width, height: needHeight });
    await settle(page);
  }
  return unionBox(page, selectors);
}

async function captureViewport(browser, sharp, spec) {
  const { context, page } = await openShotPage(browser, spec);
  try {
    if (spec.prepare) await spec.prepare(page);
    const buffer = await page.screenshot({ animations: "disabled" });
    return await savePng(sharp, spec.file, buffer);
  } finally {
    await context.close();
  }
}

async function captureCrop(browser, sharp, spec) {
  const { context, page } = await openShotPage(browser, spec);
  try {
    if (spec.prepare) await spec.prepare(page);
    const pad = spec.pad ?? CROP_PAD;
    const box = await expandViewportIfNeeded(page, spec.selectors, spec.width, pad);
    const vp = page.viewportSize();
    const clip = clampClip(box, pad, vp.width, vp.height);
    const buffer = await page.screenshot({ clip, animations: "disabled" });
    return await savePng(sharp, spec.file, buffer);
  } finally {
    await context.close();
  }
}

const SHOTS = [
  {
    file: "overview-light.png",
    mode: "viewport",
    route: "showcase?bare=1&scheme=light",
    width: 1440,
    height: 900,
    prepare: async (page) => {
      await page.locator('[data-test-id="showcase-contracts-table"] .ant-table-tbody tr.ant-table-row').first().waitFor();
      await settle(page);
    },
  },
  {
    // 分享链接时的封面图(1280×640),随在线演示发布。
    file: "../../gallery/public/og.png",
    mode: "viewport",
    route: "showcase?bare=1&scheme=light",
    width: 1280,
    height: 640,
  },
  {
    file: "overview-dark.png",
    mode: "viewport",
    route: "showcase?bare=1&scheme=dark",
    width: 1440,
    height: 900,
    prepare: async (page) => {
      await page.waitForFunction(() => document.documentElement.getAttribute("data-color-scheme") === "dark");
      await page.locator('[data-test-id="showcase-contracts-table"] .ant-table-tbody tr.ant-table-row').first().waitFor();
      await settle(page);
    },
  },
  {
    file: "overview-phone.png",
    mode: "viewport",
    route: "showcase?bare=1&scheme=light",
    width: 390,
    height: 844,
  },
  {
    file: "table.png",
    mode: "crop",
    route: "data-table?bare=1&scheme=light",
    width: 1200,
    height: 1200,
    pad: 16,
    selectors: ['[data-test-id="data-table-server"] [data-part="card"]'],
    prepare: async (page) => {
      await page.addStyleTag({
        content: '.p-6 { padding: 16px !important; } [data-part="gallery-demo"] > header { display: none !important; } [data-test-id="data-table-url"] { visibility: hidden; }',
      });
      await page.locator('[data-test-id="contracts"] .ant-table-tbody tr.ant-table-row').first().waitFor();
      await settle(page);
    },
  },
  {
    file: "form.png",
    mode: "crop",
    route: "templates?bare=1&scheme=light",
    width: 1100,
    height: 900,
    pad: 10,
    selectors: ['[data-test-id="tpl-form"]'],
    prepare: async (page) => {
      await page.locator("#tpl-customer").fill("示例科技");
      await page.locator("#tpl-amount").fill("120,000.00");
      await page.locator("#tpl-date").fill("2026-10-16");
      await page.locator("#tpl-note").fill("分两期付款，验收后结清。");
      await page.evaluate(() => document.activeElement?.blur());
      await settle(page);
    },
  },
  {
    file: "charts.png",
    mode: "crop",
    route: "charts?bare=1&scheme=light",
    width: 1248,
    height: 1200,
    pad: 16,
    selectors: ['[data-test-id="charts-line"]', '[data-test-id="charts-column"]', '[data-test-id="charts-bar"]', '[data-test-id="charts-pie"]'],
    prepare: async (page) => {
      await page.addStyleTag({
        content: '[data-part="gallery-demo"] > header { display: none !important; } [data-gallery-page="charts"] { gap: 16px !important; }',
      });
      await settle(page);
    },
  },
  {
    file: "ai-assistant.png",
    mode: "crop",
    route: "ai-assistant?bare=1&scheme=light",
    width: 1280,
    height: 1028,
    pad: 16,
    selectors: ['[data-test-id="ai-demo"]'],
  },
  {
    file: "calendar.png",
    mode: "crop",
    route: "enterprise-calendar?bare=1&scheme=light",
    width: 1280,
    height: 1200,
    pad: 6,
    // 只截上半年:整年过长。
    selectors: ['[data-test-id="enterprise-calendar-demo-regenerate"]', '[data-part="calendar-month"][data-month="1"]', '[data-part="calendar-month"][data-month="6"]', '[data-part="calendar-holidays"]'],
  },
];

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const sharp = loadSharp();
  const server = await ensurePreviewServer();
  const browser = await chromium.launch();
  try {
    for (const spec of SHOTS) {
      const size = spec.mode === "viewport" ? await captureViewport(browser, sharp, spec) : await captureCrop(browser, sharp, spec);
      const kb = (size / 1024).toFixed(1);
      const flag = size > MAX_BYTES ? " [OVER 450 KB]" : "";
      console.log(`${spec.file.padEnd(20)} ${kb.padStart(6)} KB${flag}`);
    }
  } finally {
    await browser.close();
    await server.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
