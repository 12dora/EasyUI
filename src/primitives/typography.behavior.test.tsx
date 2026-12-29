// @vitest-environment happy-dom
/**
 * User risk: 此前只把 `Field` 的标签/提示/错误抬到 12px,套件里另外十来处仍然是
 * 11px / 10px 的标签、`uppercase tracking-` 的眉标题、以及用 `--signal` 直出的红色文字。
 * 同一个界面里两套口径比任何一套单独存在都糟:用户会以为字号差异代表信息层级差异。
 *
 * 这里既钉住组件级的口径,也做一次全 src 静态扫描 —— 组件用例只能覆盖被 import 的那几个,
 * 而"12px 下限"和"不许再有 uppercase"是套件级不变量,必须整棵树一起看。
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { AppErrorState } from "./app-error-state";
import { Badge } from "./badge";
import { InlineNotice } from "./inline-notice";
import { PageHeader } from "./page-header";
import { Section } from "./section";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SRC_ROOT = path.resolve(import.meta.dirname, "..");
const SCANNED = /\.(?:ts|tsx|css)$/;

/**
 * 允许留在 12px 以下的一处,理由不是"文案太挤":
 * 它是烤进固定几何里的字形,抬字号就等于改布局,而排版一致性不该顺手改版式。
 */
const SUB_12PX_EXEMPT: Record<string, string> = {
  "enterprise/topbar-actions.tsx": "未读数字长在 h-4 的红点里,抬字号会把圆点撑变形",
};

/**
 * `--signal` / `--status-pending` / `--evergreen` / `--plum` 是填充档,各自都有承载文字的 `-ink` 兄弟。
 * 它们一旦出现在 `text-` 工具类里,就说明有文字直接吃了填充色的对比度(红 4.83:1、琥珀 3.19:1、
 * 绿 3.77:1,后两者本来就不过 AA)。下面几处例外的共同点是:着色对象是 aria-hidden 的字形或
 * 必填星号 —— 是标记不是文案,按 1.4.11 的 3:1 图形口径走,而不是 4.5:1 的文本口径。
 *
 * `--bond` 不在这张表里:靛蓝在自家 8% 底色上仍有 5.58:1,是唯一不需要 `-ink` 兄弟的强调色。
 */
const FILL_TOKEN_AS_TEXT_EXEMPT: Record<string, string> = {
  "primitives/field.tsx": "必填星号 *;同一行的 label 与 error 文案分别走 ink / signal-ink",
  "enterprise/topbar-actions.tsx": "通知条目的 × 关闭字形 hover 变红;可及名称在 aria-label 上,同文件的文案已走 signal-ink",
  "primitives/feedback-tone.ts": "Toast 白卡上的 aria-hidden 状态图标(图形 ≥ 3:1);toast 正文走 ink",
  "enterprise-local-accounts/create-modal.tsx": "aria-hidden 的必填星号",
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    if (!SCANNED.test(entry.name) || /\.test\./.test(entry.name)) return [];
    return [full];
  });
}

/** 注释里出现"uppercase""11px"是在解释为什么不用,不该被当成违规。 */
function stripComments(content: string): string {
  return content.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function scan(): { rel: string; body: string }[] {
  return sourceFiles(SRC_ROOT).map((file) => ({
    rel: path.relative(SRC_ROOT, file).split(path.sep).join("/"),
    body: stripComments(readFileSync(file, "utf8")),
  }));
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("套件级排版下限", () => {
  it("除两处图标字形外,src 里没有 12px 以下的文本", () => {
    const offenders = scan().flatMap(({ rel, body }) => {
      if (rel in SUB_12PX_EXEMPT) return [];
      const utility = [...body.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].filter(
        ([, size]) => Number(size) < 12,
      );
      const css = [...body.matchAll(/font-size:\s*([\d.]+)rem/g)].filter(
        ([, rem]) => Number(rem) < 0.75,
      );
      return [...utility, ...css].map(([match]) => `${rel}: ${match}`);
    });

    expect(offenders).toEqual([]);
  });

  it("src 里不写 Tailwind 内置字号(text-xs / sm / base / lg / xl …):只用字号档 token(0.34)", () => {
    const BUILTIN = /(?:^|[\s"'`:])(text-(?:xs|sm|base|lg|xl|[2-9]xl))(?=[\s"'`]|$)/gm;
    const offenders = scan()
      .filter(({ rel }) => !rel.endsWith(".css"))
      .flatMap(({ rel, body }) => [...body.matchAll(BUILTIN)].map(([, match]) => `${rel}: ${match}`));

    expect(offenders).toEqual([]);
  });

  it("src 里不再有 uppercase —— 对 CJK 是空操作,对拉丁是喊话", () => {
    const offenders = scan()
      .filter(({ body }) => /\buppercase\b/.test(body))
      .map(({ rel }) => rel);

    expect(offenders).toEqual([]);
  });

  it("填充档 --signal / --status-pending / --evergreen / --plum 不给文字上色(aria-hidden 字形除外)", () => {
    const offenders = scan().flatMap(({ rel, body }) => {
      if (rel in FILL_TOKEN_AS_TEXT_EXEMPT) return [];
      return [...body.matchAll(/text-\[rgb\(var\(--(?:signal|status-pending|evergreen|plum)\)\)\]/g)].map(
        ([match]) => `${rel}: ${match}`,
      );
    });

    expect(offenders).toEqual([]);
  });
});

describe("标签与眉标题", () => {
  it("Badge:12px、无 uppercase / tracking(状态词是文案,不是编码)", async () => {
    view = await mount(<Badge tone="danger">同步失败</Badge>);
    const badge = view.host.firstElementChild as HTMLElement;

    expect(badge.textContent).toBe("同步失败");
    expect(badge.className).toContain("text-caption");
    expect(badge.className).not.toContain("uppercase");
    expect(badge.className).not.toContain("tracking-");
    // 盒子 22px:text-caption 行高 18 + py-px + 1px 边框,与正文行高(22)一致,不撑高所在行。
    expect(badge.className).toContain("py-px");
  });

  it("Section 序号:12px,且不再把两位数字用 tracking 撑散", async () => {
    view = await mount(
      <Section index="01" title="访问设置">
        <p>正文</p>
      </Section>,
    );
    const index = view.host.querySelector("header span") as HTMLElement;

    expect(index.textContent).toBe("01");
    expect(index.className).toContain("text-caption");
    expect(index.className).toContain("tabular-nums");
    expect(index.className).not.toContain("tracking-");
  });

  it("PageHeader:眉标题只靠 .eyebrow 一处定义,副信息行 12px", async () => {
    // 副信息行只放数据时间 / 状态;编号之类的单据要素放正文摘要卡(反例不再写进测试)。
    view = await mount(<PageHeader eyebrow="身份与权限" title="访问设置" dataAsOf={<span>数据截至 10:30</span>} />);
    const eyebrow = view.host.querySelector(".eyebrow") as HTMLElement;
    const meta = view.host.querySelector("[data-part='page-header-meta']") as HTMLElement;

    expect(eyebrow.textContent).toBe("身份与权限");
    // 排版仍然只由 .eyebrow 一处定义:除了间距,不许再叠字号 / 字距 / 颜色。
    expect(eyebrow.className.split(/\s+/).filter((token) => token !== "eyebrow")).toEqual(["mb-1"]);
    expect(meta.className).toContain("text-caption");
    // meta 行用常规字体 + 等宽数字,不再整行等宽字体(中文与日期混排时更易读)。
    expect(meta.className).not.toContain("font-mono");
    expect(meta.className).toContain("tabular-nums");
  });

  it("Section 标题走 text-section-title,不再比页标题大", async () => {
    view = await mount(
      <Section title="访问设置">
        <p>正文</p>
      </Section>,
    );
    const h2 = view.host.querySelector("h2") as HTMLElement;
    expect(h2.className).toContain("text-section-title");
    expect(h2.className).toContain("font-semibold");
    expect(h2.className).not.toContain("text-[24px]");
  });
});

describe("字号档令牌(theme.css)", () => {
  const theme = () => readFileSync(path.join(SRC_ROOT, "theme.css"), "utf8");
  const px = (name: string): number => {
    const found = new RegExp(String.raw`--text-size-${name}:\s*(\d+)px\s*;`).exec(theme());
    if (!found) throw new Error(`theme.css 里找不到 --text-size-${name}`);
    return Number(found[1]);
  };
  const SCALE: Record<string, number> = {
    "page-title": 22,
    "section-title": 16,
    "card-title": 16,
    body: 14,
    "body-plus": 16,
    label: 13,
    caption: 12,
    stat: 26,
    prose: 15,
  };

  it("每一档都有字号与行高,并映射进 @theme inline", () => {
    const css = theme();
    for (const [name, size] of Object.entries(SCALE)) {
      expect(px(name)).toBe(size);
      expect(css).toMatch(new RegExp(String.raw`--text-size-${name}-lh:\s*\d+px\s*;`));
      expect(css).toContain(`--text-${name}: var(--text-size-${name});`);
      expect(css).toContain(`--text-${name}--line-height: var(--text-size-${name}-lh);`);
    }
  });

  it("页标题大于区块标题,区块标题大于正文,正文大于字段标签,标签大于说明", () => {
    expect(px("page-title")).toBeGreaterThan(px("section-title"));
    expect(px("section-title")).toBeGreaterThan(px("body"));
    expect(px("body")).toBeGreaterThan(px("label"));
    expect(px("label")).toBeGreaterThan(px("caption"));
  });
});

describe("颜色承载文字时用 -ink 档", () => {
  it("InlineNotice 的 error:文字 signal-ink,边框与底色仍是 signal,role=alert 未变", async () => {
    view = await mount(<InlineNotice tone="error" title="导入失败" message="第 3 行邮箱重复" />);
    const notice = view.host.querySelector<HTMLElement>("[data-tone]") as HTMLElement;

    expect(notice.getAttribute("role")).toBe("alert");
    expect(notice.className).toContain("text-[rgb(var(--signal-ink))]");
    expect(notice.className).toContain("bg-signal-soft");
    expect(notice.className).toContain("border-[rgb(var(--signal))]/30");
  });

  it("InlineNotice 的 warning:文字 status-pending-ink,边框与底色仍是 status-pending,role=status 未变", async () => {
    view = await mount(<InlineNotice tone="warning" title="同步延迟" message="队列已积压 12 分钟" />);
    const notice = view.host.querySelector<HTMLElement>("[data-tone]") as HTMLElement;

    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(notice.className).not.toContain("text-[rgb(var(--status-pending))]");
    expect(notice.className).toContain("bg-status-pending-soft");
    expect(notice.className).toContain("border-[rgb(var(--status-pending))]/35");
  });

  it("InlineNotice 的 success:文字 evergreen-ink,边框与底色仍是 evergreen", async () => {
    view = await mount(<InlineNotice tone="success" title="导入完成" message="新增 12 条" />);
    const notice = view.host.querySelector<HTMLElement>("[data-tone]") as HTMLElement;

    expect(notice.className).toContain("text-[rgb(var(--evergreen-ink))]");
    expect(notice.className).not.toContain("text-[rgb(var(--evergreen))]");
    expect(notice.className).toContain("bg-evergreen-soft");
    expect(notice.className).toContain("border-[rgb(var(--evergreen))]/30");
  });

  it("InlineNotice 的 info:链接色 --amber 压在实色 --amber-soft 上(「深色统一」唯一的亮主色底)", async () => {
    view = await mount(<InlineNotice tone="info" message="同步将在 5 分钟后开始" />);
    const notice = view.host.querySelector<HTMLElement>("[data-tone]") as HTMLElement;

    expect(notice.className).toContain("text-[rgb(var(--amber))]");
    expect(notice.className).toContain("bg-amber-soft");
    expect(notice.className).not.toContain("--bond");
  });

  it("Badge 的 success:文字 evergreen-ink,边框与底色仍是 evergreen", async () => {
    view = await mount(<Badge tone="success">已启用</Badge>);
    const badge = view.host.firstElementChild as HTMLElement;

    expect(badge.textContent).toBe("已启用");
    expect(badge.className).toContain("border-[rgb(var(--evergreen))]/40");
    expect(badge.className).toContain("bg-evergreen-soft");
    // 12px 的标签:填充绿在自家底色上只有 3.42:1,必须换 -ink 档。
    expect(badge.className).toContain("text-[rgb(var(--evergreen-ink))]");
    expect(badge.className).not.toContain("text-[rgb(var(--evergreen))]");
  });

  it("Badge 的 warning:与 danger 同一条着色配方,只是换成琥珀的填充档 / -ink 档", async () => {
    view = await mount(<Badge tone="warning">待批改</Badge>);
    const badge = view.host.firstElementChild as HTMLElement;

    expect(badge.textContent).toBe("待批改");
    // 边框与底色走填充档 `--status-pending`(`--amber` 是蓝色的主操作档,不是琥珀)。
    expect(badge.className).toContain("border-[rgb(var(--status-pending))]/40");
    expect(badge.className).toContain("bg-status-pending-soft");
    // 文字走 -ink 档:12px 的标签吃填充色在自家底色上只有 2.9:1。
    expect(badge.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(badge.className).not.toContain("text-[rgb(var(--status-pending))]");
    // 与兄弟色档共用同一套配方(/40 边框 + 实色 -soft 底),没有自造一份。
    const recipe = (className: string) => className.replace(/--status-pending-ink|--status-pending|--signal-ink|--signal|status-pending-soft|signal-soft/g, "X");
    const dangerView = await mount(<Badge tone="danger">同步失败</Badge>);
    expect(recipe(badge.className)).toBe(recipe((dangerView.host.firstElementChild as HTMLElement).className));
    await dangerView.unmount();
  });

  it("AppErrorState 的 503 圆标是 aria-hidden 字形,但图标也要 ≥3:1,所以同样走 -ink 档", async () => {
    view = await mount(<AppErrorState kind="resourceUnavailable" size="page" title="服务暂不可用" testId="err" />);
    const icon = view.host.querySelector('[data-test-id="err-icon"]') as HTMLElement;

    expect(icon.getAttribute("aria-hidden")).toBe("true");
    // 填充档 --status-pending 在自家浅底上只有 ~2.3:1,低于图标要求的 3:1;圆标的边框与底色仍是填充档。
    expect(icon.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(icon.className).not.toContain("text-[rgb(var(--status-pending))]");
    // 这屏真正的文案不吃琥珀色:标题 ink、描述 ink-soft、状态码戳 ink-faint。
    const heading = view.host.querySelector("h1") as HTMLElement;
    expect(heading.className).toContain("text-ink");
  });

  it("AppErrorState 的状态码戳:说明档 text-caption、去掉对数字无效的 uppercase,tracking 是唯一保留的例外", async () => {
    view = await mount(<AppErrorState kind="notFound" title="页面不存在" />);
    const stamp = [...view.host.querySelectorAll("div")].find((el) => el.textContent === "404");

    expect(stamp?.className).toContain("text-caption");
    expect(stamp?.className).not.toContain("uppercase");
    // 纯数字 monospace 编码:字距是"逐位读"的设计,不是给译文加的装饰。
    expect(stamp?.className).toContain("tracking-[0.16em]");
  });
});

/**
 * 类名对了不等于对比度对了 —— 令牌值改一次就能把上面那些断言全部架空。所以直接从 theme.css
 * 读值、按 WCAG 2.1 的相对亮度公式算,把注释里写的比值钉成断言。
 */
type Rgb = [number, number, number];

function token(name: string): Rgb {
  const theme = readFileSync(path.join(SRC_ROOT, "theme.css"), "utf8");
  const found = new RegExp(String.raw`--${name}:\s*(\d+)\s+(\d+)\s+(\d+)\s*;`).exec(theme);
  if (!found) throw new Error(`theme.css 里找不到 --${name}`);
  return [Number(found[1]), Number(found[2]), Number(found[3])];
}

function contrast(fg: Rgb, bg: Rgb): number {
  const luminance = (rgb: Rgb) => {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

/** 半透明色块压在背景上之后的实际像素 —— 通知的底色就是这么来的。 */
function wash(tint: Rgb, base: Rgb, alpha: number): Rgb {
  return tint.map((c, i) => alpha * c + (1 - alpha) * base[i]) as Rgb;
}

describe("-ink 档的对比度(WCAG 2.1)", () => {
  const paper = token("paper");
  const paperDeep = token("paper-deep");

  it.each([
    ["signal-ink", "signal-soft"],
    ["status-pending-ink", "status-pending-soft"],
    ["evergreen-ink", "evergreen-soft"],
    ["amber", "amber-soft"],
  ])("通知 / 徽标文字 --%s 压在实色 --%s 底上过 AA", (textName, washName) => {
    expect(contrast(token(textName), token(washName))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["signal-ink", "status-pending-ink", "evergreen-ink", "plum-ink"])("--%s 在 paper 与 paper-deep 上都过 AA", (name) => {
    const ink = token(name);

    expect(contrast(ink, paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, paperDeep)).toBeGreaterThanOrEqual(4.5);
  });

  it("琥珀文字压在 warning 通知的实色底 --status-pending-soft 上过 AA —— 填充档在这里本来是不过的", () => {
    const fill = token("status-pending");
    // InlineNotice 的 warning: bg-status-pending-soft(实色,不随画布变)。
    const surface = token("status-pending-soft");

    expect(contrast(token("status-pending-ink"), surface)).toBeGreaterThanOrEqual(4.5);
    // 这一条才是 --status-pending-ink 存在的理由:同一块底色上,填充档只有 2.69:1。
    expect(contrast(fill, surface)).toBeLessThan(3);
  });

  /**
   * 分类徽标 —— 单选 `bond`、多选 `plum` —— 仍是 12px 文字压在自家 8% 底色上(Badge 的 tinted 配方);
   * 状态色档(evergreen / pending / signal)已改实色 -soft 底,见上面的实色底用例。
   */
  it.each([
    ["bond", "bond"],
    ["plum", "plum-ink"],
  ])("题型徽标 --%s 的文字档在自家 8%% 底色上过 AA", (fillName, textName) => {
    const fill = token(fillName);

    for (const base of [paper, paperDeep]) {
      expect(contrast(token(textName), wash(fill, base, 0.08))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("紫红也必须拆 -ink —— --plum 在自家 8% 底色上不过 AA", () => {
    const plum = token("plum");

    // 4.18:1(paper)/ 4.00:1(paper-deep):这就是 --plum-ink 存在的理由。
    expect(contrast(plum, wash(plum, paper, 0.08))).toBeLessThan(4.5);
    expect(contrast(plum, wash(plum, paperDeep, 0.08))).toBeLessThan(4.5);
  });

  it("绿与琥珀必须拆 -ink,靛蓝不用 —— 填充档在自家 8% 底色上的实测", () => {
    const green = token("evergreen");
    const indigo = token("bond");
    const amber = token("status-pending");

    // 3.42:1(paper)/ 3.28:1(paper-deep):这就是 --evergreen-ink 存在的理由。
    expect(contrast(green, wash(green, paperDeep, 0.08))).toBeLessThan(4.5);
    expect(contrast(amber, wash(amber, paperDeep, 0.08))).toBeLessThan(3);
    // --bond 没有 -ink 兄弟,正因为它自己就够:5.58:1(paper)/ 5.34:1(paper-deep)。
    expect(contrast(indigo, wash(indigo, paperDeep, 0.08))).toBeGreaterThanOrEqual(4.5);
  });
});
