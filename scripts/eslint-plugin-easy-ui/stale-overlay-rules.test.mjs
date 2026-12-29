/**
 * easy-ui/no-hand-rolled-stale-overlay 单测(eslint RuleTester,跑在 vitest 里)。
 *
 * 同一元素上「刷新信号(aria-busy,或动态的 inert={stale})+ 拦截(pointer-events-none 或 inert)+ 变淡(opacity-N)」凑齐才报;
 * 用例覆盖常见刷新遮罩与静态 inert 占位写法。
 * 骨架屏、只变淡不禁点的统计卡、单独的 inert、静态 inert 占位(禁用表单 / 骨架外壳)、禁用态装饰、KeepPreviousFrame 本身、allow 放行不报。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { STALE_RULES, easyUiPlugin } from "./index.mjs";
import { noHandRolledStaleOverlay } from "./no-hand-rolled-stale-overlay.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const languageOptions = {
  ecmaVersion: "latest",
  sourceType: "module",
  parserOptions: { ecmaFeatures: { jsx: true } },
};
const tester = new RuleTester({ languageOptions });
const tsTester = new RuleTester({ languageOptions: { ...languageOptions, parser: tsParser } });

const handRolled = { messageId: "handRolled" };
const spinMask = { messageId: "spinMask" };

tester.run("easy-ui/no-hand-rolled-stale-overlay", noHandRolledStaleOverlay, {
  valid: [
    // 首次加载骨架:aria-busy + 动画,没有 opacity + 拦截
    `const a = <div aria-busy="true" className="animate-shimmer h-8" />;`,
    `const a = <div aria-busy className="rounded bg-muted animate-pulse" />;`,
    // 只变淡不禁点的统计卡:aria-busy + opacity
    `const a = <div aria-busy={stale} className={cn("transition-opacity", stale && "opacity-60")} />;`,
    // 单独的 inert
    `const a = <div inert={!formReport}>{editor}</div>;`,
    // 禁用态装饰:拦截 + 变淡,但不是忙碌态
    `const a = <div className="pointer-events-none opacity-50">x</div>;`,
    `const a = <div className={disabled ? "pointer-events-none opacity-50" : ""}>x</div>;`,
    // 禁用占位(静态 inert + aria-disabled)
    `const a = <div inert aria-disabled="true" className="opacity-60">{form}</div>;`,
    `const a = <div inert aria-disabled aria-busy={stale} className="opacity-60" />;`,
    `const a = <fieldset disabled aria-busy={stale} className="pointer-events-none opacity-60" />;`,
    // 骨架外壳上的静态 inert + 变淡,不是刷新信号
    `const a = <div inert className="pointer-events-none opacity-50">{skeleton}</div>;`,
    `const a = <div inert className="opacity-50">{skeleton}</div>;`,
    `const a = <div inert={true} className="opacity-50">{skeleton}</div>;`,
    // 忙碌 + 拦截,没有变淡
    `const a = <div aria-busy={stale} className="pointer-events-none" />;`,
    // 明确关掉的忙碌标记
    `const a = <div aria-busy="false" className="pointer-events-none opacity-60" />;`,
    `const a = <div aria-busy={false} className="pointer-events-none opacity-60" />;`,
    `const a = <div inert={false} className="opacity-60" />;`,
    // 变量里的类名追不过去
    `const a = <div aria-busy={stale} className={fade} />;`,
    // 原语本身与它的 data-part
    `const a = <KeepPreviousFrame stale={stale} className="pointer-events-none opacity-60" aria-busy />;`,
    `const a = <Ui.KeepPreviousFrame stale={stale} inert className="opacity-60" />;`,
    `const a = <div data-part="keep-previous-frame" aria-busy className="pointer-events-none opacity-60" />;`,
    // opacity-100 以外的无关类 / 其它前缀不是 opacity 工具类
    `const a = <div aria-busy={stale} className="pointer-events-none bg-opacity" />;`,
    // allow:整文件放行
    {
      code: `const a = <div inert={stale} className="pointer-events-none opacity-60" />;`,
      filename: "app/legacy/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
  ],
  invalid: [
    // aria-busy + data-stale + pointer-events-none + opacity-60
    {
      code: `const a = <div aria-busy={stale} data-stale={stale ? "true" : undefined} className={stale ? "pointer-events-none opacity-60" : ""} />;`,
      errors: [handRolled],
    },
    // 动态 inert + 变淡(inert 即拦截)
    { code: `const a = <div inert={stale} className={cn("transition-opacity", stale && "opacity-60")} />;`, errors: [handRolled] },
    // aria-busy + pointer-events-none + opacity-60
    { code: `const a = <div aria-busy={dim} className={dim ? "pointer-events-none opacity-60" : undefined} />;`, errors: [handRolled] },
    // aria-busy + inert + clsx 组合
    {
      code: `const a = <div aria-busy={otherPeriod} inert={otherPeriod} className={clsx(otherPeriod && "pointer-events-none opacity-60")} />;`,
      errors: [handRolled],
    },
    // 静态 aria-busy="true" + inert + opacity-50
    { code: `const a = <div inert aria-busy="true" className="opacity-50">{children}</div>;`, errors: [handRolled] },
    // 静态 aria-busy="true" + pointer-events-none + opacity
    { code: `const a = <section aria-busy="true" className="pointer-events-none opacity-50" />;`, errors: [handRolled] },
    // 变体前缀 / !important / 任意值 / 模板串
    { code: `const a = <div aria-busy={stale} className="md:pointer-events-none !opacity-60" />;`, errors: [handRolled] },
    { code: `const a = <div aria-busy={stale} className="pointer-events-none opacity-[.6]" />;`, errors: [handRolled] },
    { code: "const a = <div aria-busy={stale} className={`pointer-events-none opacity-60 ${extra}`} />;", errors: [handRolled] },
    // xxxClassName(antd 风格)与多个 class 属性合并
    { code: `const a = <Panel aria-busy={stale} bodyClassName="pointer-events-none opacity-60" />;`, errors: [handRolled] },
    { code: `const a = <div aria-busy={stale} className="opacity-60" bodyClassName="pointer-events-none" />;`, errors: [handRolled] },
    // 自定义组件上同样报
    { code: `const a = <Card aria-busy={stale} className="opacity-70 pointer-events-none" />;`, errors: [handRolled] },
    // 嵌套:只报手写的那一层
    {
      code: `const a = <KeepPreviousFrame stale={stale}><div inert={stale} className="opacity-60" /></KeepPreviousFrame>;`,
      errors: [handRolled],
    },
    // allow 只放行匹配的文件
    {
      code: `const a = <div inert={stale} className="opacity-60" />;`,
      filename: "app/new/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
      errors: [handRolled],
    },
  ],
});

// 「旋转器 + 半透明遮罩」:绝对定位铺满 + 半透明背景 + 里面有旋转器(没有 aria-busy / inert 也报)。
tester.run("easy-ui/no-hand-rolled-stale-overlay (spin mask)", noHandRolledStaleOverlay, {
  valid: [
    // 不透明背景:盖得住,不是"半透明刷新层"
    `const a = <div className="absolute inset-0 bg-white"><Spin /></div>;`,
    // 半透明但里面没有旋转器(装饰层 / 渐变)
    `const a = <div className="absolute inset-0 bg-white/60" />;`,
    `const a = <div className="absolute inset-0 bg-black/40"><p>已归档</p></div>;`,
    // 有旋转器但没有半透明遮罩
    `const a = <div className="absolute inset-0 flex items-center justify-center"><Spin /></div>;`,
    // 半透明遮罩 + 旋转器,但不是铺满的绝对定位(行内加载提示、按钮里的转圈)
    `const a = <div className="relative bg-white/60"><Spin /></div>;`,
    `const a = <span className="absolute right-2 top-2 bg-white/60"><Spin size="small" /></span>;`,
    `const a = <button className="bg-white/60"><Loader2 className="animate-spin" /></button>;`,
    // 单边条带(上传进度条等):inset-x 只占一个轴,不是铺满
    `const a = <div className="absolute inset-x-0 bottom-0 bg-black/60"><Spin size="small" /></div>;`,
    `const a = <div className="absolute inset-y-0 left-0 bg-black/60"><Spin /></div>;`,
    // 背景只在交互态才有(悬停 / 聚焦 / 按下):不是常驻遮罩
    `const a = <div className="absolute inset-0 hover:bg-black/40">{uploading && <Spin />}</div>;`,
    `const a = <div className="absolute inset-0 group-hover:bg-white/60 focus-visible:bg-white/60"><Spin /></div>;`,
    // fixed 整屏弹层 scrim 不在本规则范围
    `const a = <div className="fixed inset-0 bg-black/40"><Spin /></div>;`,
    // 背景只是位置 / 大小工具类,不是颜色
    `const a = <div className="absolute inset-0 bg-center bg-opacity-60"><Spin /></div>;`,
    // 变量里的类名追不过去
    `const a = <div className={maskClass}><Spin /></div>;`,
    // <Spin spinning> 包裹内容的写法本身不是遮罩层
    `const a = <Spin spinning={loading}><Table /></Spin>;`,
    // 原语本身
    `const a = <KeepPreviousFrame stale={stale} className="absolute inset-0 bg-white/60"><Spin /></KeepPreviousFrame>;`,
    // allow 放行
    {
      code: `const a = <div className="absolute inset-0 bg-white/60"><Spin /></div>;`,
      filename: "app/legacy/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
  ],
  invalid: [
    // 条件渲染的绝对定位半透明层,里面 antd Spin
    { code: `const a = <div className="relative">{rows}{loading && <div className="absolute inset-0 flex items-center justify-center bg-white/60"><Spin /></div>}</div>;`, errors: [spinMask] },
    // 真实宿主写法:任意值色 + 透明度
    { code: `const a = <div className="absolute inset-0 z-10 flex items-center justify-center bg-[rgb(var(--paper))]/55"><Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-[rgb(0_0_0_/_50%)]"><Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-[hsl(0_0%_100%_/_0.6)]"><Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-4 bg-white/60"><Spin /></div>;`, errors: [spinMask] },
    // 基础背景在,同时有悬停变体:照报
    { code: `const a = <div className="absolute inset-0 bg-white/60 hover:bg-white/70"><Spin /></div>;`, errors: [spinMask] },
    // 令牌色 + 透明度
    { code: `const a = <div className="absolute inset-0 bg-paper/70"><Spin size="small" /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-black/[.4]"><Spinner /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-(--scrim)/50"><Spin /></div>;`, errors: [spinMask] },
    // 任意值 rgba 带透明度
    { code: `const a = <div className="absolute inset-0 bg-[rgba(255,255,255,0.6)]"><Spin /></div>;`, errors: [spinMask] },
    // 旧写法 bg-opacity-N
    { code: `const a = <div className="absolute inset-0 bg-white bg-opacity-60"><Spin /></div>;`, errors: [spinMask] },
    // 铺满的几种写法
    { code: `const a = <div className="absolute top-0 right-0 bottom-0 left-0 bg-white/60"><Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute size-full bg-white/60"><Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-x-0 inset-y-0 bg-white/60"><Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute w-full h-full bg-white/60"><Spin /></div>;`, errors: [spinMask] },
    // 变体前缀 / cn() / 三元
    { code: `const a = <div className={cn("absolute inset-0 dark:bg-black/50", "bg-white/60")}><Spin /></div>;`, errors: [spinMask] },
    // 旋转器的几种写法:lucide 图标 + animate-spin、成员写法、嵌套在条件和别的元素里
    { code: `const a = <div className="absolute inset-0 bg-white/60"><Loader2 className="size-5 animate-spin" /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-white/60"><span className="animate-spin" /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-white/60"><Ui.Spin /></div>;`, errors: [spinMask] },
    { code: `const a = <div className="absolute inset-0 bg-white/60"><div className="flex">{loading ? <LoaderCircle /> : null}</div></div>;`, errors: [spinMask] },
    // 只报遮罩那一层(旋转器本身不报)
    { code: `const a = <section><div className="absolute inset-0 bg-white/60"><Spin /></div></section>;`, errors: [spinMask] },
  ],
});

tsTester.run("easy-ui/no-hand-rolled-stale-overlay (ts)", noHandRolledStaleOverlay, {
  valid: [`const a = <div aria-busy={stale} className={("opacity-60" as string)} />;`],
  invalid: [
    {
      code: `const a = <div aria-busy={stale} className={(stale ? "pointer-events-none opacity-60" : "") as string} />;`,
      errors: [handRolled],
    },
  ],
});

describe("easy-ui no-hand-rolled-stale-overlay 注册", () => {
  it("规则挂在插件上并归入 STALE_RULES", () => {
    expect(easyUiPlugin.rules["no-hand-rolled-stale-overlay"]).toBe(noHandRolledStaleOverlay);
    expect(STALE_RULES).toEqual(["easy-ui/no-hand-rolled-stale-overlay"]);
  });
});
