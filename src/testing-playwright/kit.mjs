/**
 * 对齐 / 手机巡检的公共部分:常量、页内度量工具(`window.__easyAlignKit`)、稳定打开页面与等待。
 * 写成纯 ES 模块(.mjs)而不是 .ts:Playwright 不转译 node_modules 里的 .ts,宿主装 tgz 后必须开箱可用;
 * 类型在同目录的 `index.d.mts`。本文件**不依赖** `@playwright/test`:宿主的 Page 结构上满足 `AuditPage` 即可。
 */

export const ALIGNMENT_TOLERANCE_PX = 1;

/**
 * 巡检视口矩阵。`audits` 决定在该视口跑多少:
 * - `full`:全部陈列页 × 全部审计(旧不变量 + 新不变量 + 手机项);
 * - `core`:只跑几何类新不变量 + 横向滚动(+ 手机项),陈列站配合只巡检版式敏感页 —— 在中间宽度各跑一遍全站得不偿失,
 *   而这些宽度正是「卡片/表格切换」「侧栏窄轨/钉住」「触屏」这类断点错位最容易出现的地方。
 * `touch` = 触屏手机(Playwright `hasTouch` + `isMobile`,粗指针);`sidebar: "pinned"` = 窄档(768–1279)下把侧栏钉成展开,
 * 经 localStorage 播种(见 `alignmentStorageSeed`),只对带 AppShell 的页面有影响。
 */
export const ALIGNMENT_VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900, audits: "full" },
  { name: "desktop-1024", width: 1024, height: 768, audits: "core" },
  { name: "desktop-1024-pinned", width: 1024, height: 768, audits: "core", sidebar: "pinned" },
  { name: "tablet-720", width: 720, height: 900, audits: "core" },
  { name: "phone-600", width: 600, height: 900, audits: "core", touch: true },
  { name: "mobile-390", width: 390, height: 844, audits: "full" },
];

/** 侧栏记忆的存储键与「窄档钉住展开」的值;与 `src/shell/sidebar-state.ts` 的 `SIDEBAR_STORAGE_KEY` 同值(本文件不 import 库源码)。 */
const SIDEBAR_STORAGE_KEY = "easyui.shell.sidebar";
const SIDEBAR_PINNED_VALUE = JSON.stringify({ narrow: false });

/** 给 `test.use()` 的浏览器上下文选项:视口尺寸,触屏视口另带 `hasTouch` / `isMobile`。 */
export function alignmentViewportOptions(viewport) {
  const base = { viewport: { width: viewport.width, height: viewport.height } };
  return viewport.touch ? { ...base, hasTouch: true, isMobile: true } : base;
}

/** 该视口需要在页面脚本之前写入 localStorage 的键值对(`page.addInitScript` 用);没有则为空数组。 */
export function alignmentStorageSeed(viewport) {
  return viewport.sidebar === "pinned" ? [[SIDEBAR_STORAGE_KEY, SIDEBAR_PINNED_VALUE]] : [];
}

/** 库的手机断点(rem)= `src/breakpoints.ts` 的 `BREAKPOINTS_REM.viewport.md`;本文件不 import 库源码,`breakpoints.test.ts` 核对同值。 */
const PHONE_BREAKPOINT_REM = 48;
/** 巡检浏览器按 16px 根字号(浏览器默认)跑,rem 断点在这里换算成整数 px。 */
const AUDIT_ROOT_FONT_PX = 16;

/**
 * 视口宽度不超过它就当手机跑手机专属项:手机断点 `md`(48rem)在 16px 根字号下是 768px,所以 ≤ 767,含 600 / 720 的中间宽度。
 * 派生自断点表(`PHONE_BREAKPOINT_REM × 16 - 1`);巡检浏览器若改了根字号,断点随之移动,这里不会跟着变 ——
 * 手机专属项按此值判定,默认字号之外不保证。手机专属项:overflow-x / topbar-overflow / card-child-indent。
 */
export const PHONE_MAX_WIDTH_PX = PHONE_BREAKPOINT_REM * AUDIT_ROOT_FONT_PX - 1;

/** 卡片形态展开箭头的容差:箭头自带 `mt-0.5`(2px)是有意的,1px 会假红。 */
export const CARD_EXPAND_TOLERANCE_PX = 2;

/** 库默认的卡片树缩进(`table-cards-tree.tsx` 的 DEFAULT_CARD_INDENT);宿主改了 `indentSize` 时传自己的值。 */
export const CARD_CHILD_INDENT_PX = 16;

/** 固定的「现在」:相对时间(「3 分钟前」「今天」)、数据截至等文案每次运行都一样。 */
const GALLERY_FIXED_TIME = new Date("2026-10-15T10:30:00+08:00");

const DEFAULT_READY_SELECTOR = "[data-gallery-page]";

/** `page.goto` 的默认超时(毫秒);开发服务器冷编译更慢时由 `openStable` 的 `timeout` 选项调大。 */
export const DEFAULT_OPEN_TIMEOUT_MS = 60_000;

/**
 * 打开页面并等到布局稳定:固定时钟、网络空闲、页面挂载、字体就绪、有限动画结束、加载态不再变化、几何稳定。
 * `target` 以 `/` 开头按宿主路径原样打开(不等 `readySelector`,除非显式传入);否则当陈列页 id
 * (`card`、`card?break=footer`)打开 `/#/<id>`。只固定 Date,定时器照常走:演示用的假后端延迟仍会完成。
 * `options.timeout`(毫秒)按**每一步**生效(`goto` / 等 `readySelector` 挂载),不是整个打开过程的总时限:默认 60 秒只用于 `goto`;显式传入时两步各用该值
 * (开发服务器冷编译时首个页面可能很慢)。
 */
/** 页面本身报错(如开发服务器编译失败返回 500)时直接失败:否则错误页也会被当成正常页面去巡检、照样「通过」。 */
function assertPageOk(url, response) {
  const status = response?.status?.() ?? 0;
  if (status >= 400) throw new Error(`openStable: ${url} 返回 HTTP ${status}`);
}

export async function openStable(page, target, options = {}) {
  const fixedTime = options.fixedTime === undefined ? GALLERY_FIXED_TIME : options.fixedTime;
  if (fixedTime) await page.clock.setFixedTime(fixedTime);
  const isPath = target.startsWith("/");
  const url = isPath ? target : `/#/${target}`;
  assertPageOk(url, await page.goto(url, { waitUntil: "networkidle", timeout: options.timeout ?? DEFAULT_OPEN_TIMEOUT_MS }));
  const ready = options.readySelector ?? (isPath ? null : DEFAULT_READY_SELECTOR);
  if (ready) {
    const waitOptions = options.timeout === undefined ? { state: "attached" } : { state: "attached", timeout: options.timeout };
    await page.locator(ready).first().waitFor(waitOptions);
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await settle(page);
}

/**
 * 在任何页面脚本之前把 `entries` 写进该页面所在源的 localStorage(经 `page.addInitScript`)。
 * `entries` 可以是 `{ key: value }` 或 `[key, value][]`(后者就是 `alignmentStorageSeed` 的返回值);
 * 值必须已是字符串(对象请先 `JSON.stringify`)。没有条目就什么都不做。要在 `openStable` / `page.goto` **之前**调用。
 *
 * 初始化脚本在每次导航 / 刷新时都会重新执行:
 * - 默认(`onlyIfAbsent: false`)每次都**覆盖**这些键 —— 重复导航的结果确定,但页面在两次导航之间自己写的值会被还原;
 * - `onlyIfAbsent: true` 只写**当前不存在**的键,页面(或测试)改过的值刷新后保留,适合「首次预置、之后由应用接管」。
 * localStorage 本来就按源隔离;传 `options.origin`(如 `"http://localhost:5173"`,带路径 / 末尾斜杠也行,按 `new URL(origin).origin` 归一)
 * 时还会跳过其他源的 iframe。`origin` 不是合法 URL 时直接抛错,而不是悄悄什么都不播种。
 */
export async function seedLocalStorage(page, entries, options = {}) {
  const origin = normalizeOrigin(options.origin);
  const pairs = Array.isArray(entries) ? entries : Object.entries(entries);
  if (pairs.length === 0) return;
  await page.addInitScript(applyLocalStorageSeed, { pairs, origin, onlyIfAbsent: options.onlyIfAbsent === true });
}

/** `seedLocalStorage` 的 `origin` 归一成 `URL.origin`(Node 侧完成,页内只做字符串比较);未传返回 null。 */
function normalizeOrigin(origin) {
  if (origin === undefined || origin === null) return null;
  try {
    return new URL(origin).origin;
  } catch {
    throw new TypeError(`seedLocalStorage: invalid origin ${JSON.stringify(origin)}; pass a URL such as "http://localhost:5173"`);
  }
}

/** 等有限动画结束、加载态稳定、几何稳定;改过视口尺寸后也调用一次。 */
export async function settle(page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  await page.evaluate(waitForBusySettled, { maxMs: 5000, quietMs: 500 });
  await page.evaluate(waitForStableLayout, { maxMs: 2000, sample: 50 });
}

/* ---------- 以下函数经 `page.evaluate` / `page.addInitScript` 序列化到浏览器执行:不得引用模块作用域里的任何东西 ---------- */

/** 初始化脚本:写 localStorage;存储不可用(不透明源、被禁用)时静默跳过,不让页面脚本因此报错。 */
function applyLocalStorageSeed(seed) {
  if (seed.origin && window.location.origin !== seed.origin) return;
  try {
    for (const [key, value] of seed.pairs) {
      if (seed.onlyIfAbsent && window.localStorage.getItem(key) !== null) continue;
      window.localStorage.setItem(key, value);
    }
  } catch {
    /* 存储不可用:不播种 */
  }
}

/**
 * 加载态(aria-busy、antd Spin、骨架闪烁)消失,或数量连续 quietMs 不变即放行 —— 陈列页里刻意常驻的
 * 「加载中」演示不会让它一直等;最多等 maxMs。
 */
function waitForBusySettled(opts) {
  const selector = '[aria-busy="true"], .ant-spin-spinning, .ant-skeleton-active';
  const count = () => document.querySelectorAll(selector).length;
  const deadline = performance.now() + opts.maxMs;
  return new Promise((resolve) => {
    let last = count();
    let quietSince = performance.now();
    const poll = () => {
      const now = performance.now();
      const next = count();
      if (next !== last) quietSince = now;
      last = next;
      if (next === 0 || now - quietSince >= opts.quietMs || now > deadline) resolve();
      else setTimeout(poll, 100);
    };
    poll();
  });
}

/**
 * JS 驱动的动效(motion 弹簧等)不进 document.getAnimations():连续两帧里页面根及前 N 个后代的矩形
 * 都不变才算稳定;最多等 maxMs,超时也放行(由断言暴露问题,而不是卡死)。
 */
function waitForStableLayout(opts) {
  const root = document.querySelector("[data-gallery-page]") ?? document.body;
  const nodes = [root, ...Array.from(root.querySelectorAll("*")).slice(0, opts.sample)];
  const snapshot = () =>
    nodes
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `${r.x},${r.y},${r.width},${r.height}`;
      })
      .join("|");
  const deadline = performance.now() + opts.maxMs;
  return new Promise((resolve) => {
    let last = snapshot();
    let stableTicks = 0;
    const tick = () => {
      const next = snapshot();
      stableTicks = next === last ? stableTicks + 1 : 0;
      last = next;
      if (stableTicks >= 2 || performance.now() > deadline) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** 在页面里装好度量工具箱(`window.__easyAlignKit`),各审计函数共用。 */
export function installKit(tolerance) {
  /** 可读选择器:最近的测试 id 作用域 + data-part(无则标签名)+ 文档内序号。 */
  const label = (el) => {
    const part = el.getAttribute("data-part");
    const base = part ? `[data-part="${part}"]` : el.tagName.toLowerCase();
    const nth = Array.from(document.querySelectorAll(base)).indexOf(el);
    const scoped = el.closest("[data-test-id],[data-testid]");
    const id = scoped?.getAttribute("data-test-id") ?? scoped?.getAttribute("data-testid");
    return `${base}#${nth}${id ? ` in [data-test-id="${id}"]` : ""}`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  /** 宿主豁免:违规元素或其祖先的 `data-align-ignore` 列出该规则名(空格分隔),或写 `*` 豁免全部规则。 */
  const ignored = (el, rule) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const tokens = (n.getAttribute("data-align-ignore") ?? "").trim().split(/\s+/);
      if (tokens.includes(rule) || tokens.includes("*")) return true;
    }
    return false;
  };
  const report = (out, v) => {
    if (ignored(v.el, v.rule)) return;
    out.push({ rule: v.rule, selector: label(v.el), delta: Math.abs(v.delta), detail: v.detail });
  };
  const push = (out, v) => {
    if (Math.abs(v.delta) > tolerance) report(out, v);
  };
  /** 一组元素里某个量的偏差:与组内最小值比较,逐个报超差的元素。 */
  const spread = (out, rule, items, what) => {
    if (items.length < 2) return;
    const base = Math.min(...items.map((i) => i.value));
    for (const i of items) push(out, { rule, el: i.el, delta: i.value - base, detail: `${what} ${i.value.toFixed(1)} vs ${base.toFixed(1)}` });
  };
  /** 提示(0.45):不判失败的人工复核项,同样尊重 `data-align-ignore`;`geometry` 只放数字(JSON 可序列化)。 */
  const note = (out, v) => {
    if (ignored(v.el, v.rule)) return;
    out.push({ rule: v.rule, selector: label(v.el), detail: v.detail, geometry: v.geometry ?? {} });
  };
  window.__easyAlignKit = { tolerance, label, visible, ignored, push, report, spread, note };
}
