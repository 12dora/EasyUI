import { expect, test, type Page } from "@playwright/test";

import { collectAlignmentViolations, formatViolations, openStable } from "@easy-enterprise/ui/testing/playwright";

/**
 * 钉钉 UA 模拟(DESIGN-SPEC §4,真机前的库侧兜底;真机核对见 docs/DINGTALK-DEVICE-CHECKLIST.md)。
 * 关键陈列页 × 360 / 390 / 414 × 钉钉 iOS / Android UA,触屏 + 高 DPR:
 * - 几何巡检(core + 手机项,含无横向滚动)零违规;
 * - 视口内可交互元素命中区 ≥ 44×44(`.easy-hit` 的 ::after 计入);
 * - 视口截图比对,基线 `dingtalk-<os>-<width>-<page>.png`(由维护者 `--update-snapshots` 生成后入库)。
 * 引擎仍是 Chromium:WKWebView / X5 的渲染差异只能真机验,这里只锁布局与命中区。
 */

test.describe.configure({ mode: "parallel" });

const DINGTALK_UA = {
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AliApp(DingTalk/7.6.0) com.laiwang.DingTalk/37000000 Channel/201200 language/zh-Hans-CN WK",
  android:
    "Mozilla/5.0 (Linux; U; Android 13; zh-CN; V2203A Build/TP1A.220624.014) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/69.0.3497.100 UWS/3.22.2.59 Mobile Safari/537.36 AliApp(DingTalk/7.6.0) com.alibaba.android.rimet/37000000 Channel/700159 language/zh-CN",
} as const;

const DEVICES = [
  { os: "ios", width: 390, height: 844, dpr: 3 },
  { os: "ios", width: 414, height: 896, dpr: 2 },
  { os: "android", width: 360, height: 780, dpr: 3 },
  { os: "android", width: 414, height: 896, dpr: 2.75 },
] as const;

/** 紧凑外壳 + 底部导航、FormFooter 表单、表格卡片、对话框、标签页撑满、页头紧凑。 */
const PAGES = ["compact", "form", "data-table", "dialog", "tabs", "page-header"] as const;

const MIN_TARGET_PX = 44;
// 子像素取整容差。
const TARGET_TOLERANCE_PX = 0.5;

const INTERACTIVE =
  'button, a[href], [role="button"], [role="tab"], [role="checkbox"], [role="switch"], [role="menuitem"], input[type="checkbox"], input[type="radio"]';

/**
 * DESIGN-SPEC §4「已知待补」里仍未接 `.easy-hit` 的控件:`TabList` 的标签(`role="tab"`,tab-button 未接)。
 * 其余(Dialog 关闭、Toaster、Checkbox、Switch、表格展开)库里已接 `.easy-hit`,按命中区照常断言;补齐后删掉对应条目。
 */
const KNOWN_GAPS: readonly string[] = [];

/** 浏览器里量出的原始数据(回调里不做判定,复杂度留在 Node 侧的小函数里)。 */
interface TargetProbe {
  tag: string;
  testId: string | null;
  text: string;
  rect: { top: number; bottom: number; left: number; right: number; width: number; height: number };
  viewport: { width: number; height: number };
  visibility: string;
  opacity: string;
  disabled: boolean;
  hidden: boolean;
  knownGap: boolean;
  /** 自身 / 祖先 / 后代上 `.easy-hit` 的 ::after;没有 `.easy-hit` 则为 null。 */
  hit: { content: string; position: string; width: string; height: string } | null;
}

interface SmallTarget {
  label: string;
  width: number;
  height: number;
}

async function probeTargets(page: Page): Promise<TargetProbe[]> {
  return page.locator(INTERACTIVE).evaluateAll(
    (els, gaps) =>
      els.map((el) => {
        const style = getComputedStyle(el);
        const carrier = el.closest(".easy-hit") ?? el.querySelector(".easy-hit");
        const after = carrier && getComputedStyle(carrier, "::after");
        return {
          tag: el.tagName.toLowerCase(),
          testId: el.getAttribute("data-test-id"),
          text: el.getAttribute("aria-label") ?? el.textContent ?? "",
          rect: el.getBoundingClientRect().toJSON(),
          viewport: { width: window.innerWidth, height: window.innerHeight },
          visibility: style.visibility,
          opacity: style.opacity,
          disabled: el.matches(":disabled, [aria-disabled='true']"),
          hidden: el.closest("[aria-hidden='true']") !== null,
          knownGap: gaps.some((gap) => el.matches(gap)),
          hit: after ? { content: after.content, position: after.position, width: after.width, height: after.height } : null,
        };
      }),
    KNOWN_GAPS,
  );
}

function inViewport({ rect, viewport }: TargetProbe): boolean {
  return rect.bottom > 0 && rect.top < viewport.height && rect.right > 0 && rect.left < viewport.width;
}

/** 透明原生 input(antd 复选框内)由其可见外壳计量,不单独算。 */
function isRendered(probe: TargetProbe): boolean {
  return probe.rect.width > 0 && probe.rect.height > 0 && probe.visibility !== "hidden" && Number(probe.opacity) !== 0;
}

function isAudited(probe: TargetProbe): boolean {
  return isRendered(probe) && inViewport(probe) && !probe.disabled && !probe.hidden && !probe.knownGap;
}

/** `.easy-hit` 粗指针下由绝对定位的 ::after 补足命中区;细指针或无该类时为 0。 */
function easyHitSize(probe: TargetProbe): { width: number; height: number } {
  const hit = probe.hit;
  if (!hit || hit.content === "none" || hit.position !== "absolute") return { width: 0, height: 0 };
  return { width: Number.parseFloat(hit.width) || 0, height: Number.parseFloat(hit.height) || 0 };
}

function toSmallTarget(probe: TargetProbe): SmallTarget | null {
  const extra = easyHitSize(probe);
  const width = Math.max(probe.rect.width, extra.width);
  const height = Math.max(probe.rect.height, extra.height);
  if (width + TARGET_TOLERANCE_PX >= MIN_TARGET_PX && height + TARGET_TOLERANCE_PX >= MIN_TARGET_PX) return null;
  const label = `${probe.tag}[data-test-id=${probe.testId ?? ""}] "${probe.text.trim().slice(0, 20)}"`;
  return { label, width: Math.round(width), height: Math.round(height) };
}

/** 视口内可见、可用的交互元素中命中区不足 44×44 的;命中区 = 自身矩形与 `.easy-hit` ::after 取大。 */
async function collectSmallTargets(page: Page): Promise<SmallTarget[]> {
  const probes = await probeTargets(page);
  return probes.filter(isAudited).map(toSmallTarget).filter((t): t is SmallTarget => t !== null);
}

async function auditPage(page: Page, pageId: string, name: string): Promise<void> {
  await openStable(page, pageId);
  const ctx = { route: `#/${pageId}`, viewport: name };

  const violations = await collectAlignmentViolations(page, { audits: "core", phone: true });
  expect(violations, formatViolations(ctx, violations)).toEqual([]);

  const small = await collectSmallTargets(page);
  expect(small, `${ctx.route} @ ${name}: 命中区 < ${MIN_TARGET_PX}px`).toEqual([]);

  await expect(page).toHaveScreenshot(`${name}-${pageId}.png`);
}

for (const device of DEVICES) {
  const name = `dingtalk-${device.os}-${device.width}`;
  test.describe(name, () => {
    test.use({
      viewport: { width: device.width, height: device.height },
      userAgent: DINGTALK_UA[device.os],
      deviceScaleFactor: device.dpr,
      isMobile: true,
      hasTouch: true,
      locale: "zh-CN",
    });

    for (const pageId of PAGES) {
      test(pageId, ({ page }) => auditPage(page, pageId, name));
    }
  });
}
