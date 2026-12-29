/**
 * easy-ui/no-unknown-class 单测(eslint RuleTester,跑在 vitest 里)+ 登记表与 css 的同步 + 接线。
 *
 * 必报:不存在的 ui-* / eui-* 库类(含「是否想写」提示)、@theme 未登记的颜色(含各颜色工具与方向 / 变体 / 不透明度写法)、
 * 与关键字工具类只差一个字符的拼错、常见错写。
 * 放行:变体 / `!` / 不透明度 / 任意值 / 括号变量 / 动态模板的半截 token / 非类名工具的调用实参 / 数值与非颜色取值 / 选项登记的类与颜色。
 * 同步:登记表读的是随包 css 本身 —— 新增 / 改名 css 里的类或 @theme 颜色自动生效;库自己的 src 与陈列站整体必须零报错。
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tsParser from "@typescript-eslint/parser";
import { ESLint, RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { afterAll, describe, expect, it } from "vitest";

import smells, { CLASS_RULES } from "../../eslint.smells.config.mjs";
import { buildRegistry, libraryCssFiles, libraryRegistry, scanCss } from "./class-registry.mjs";
import { PLUGIN_NAME, easyUiPlugin } from "./index.mjs";
import { noUnknownClass } from "./no-unknown-class.mjs";
import { nearMiss } from "./tailwind-known.mjs";
import { classIssue } from "./unknown-class-match.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const languageOptions = { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } };
const tester = new RuleTester({ languageOptions });

const jsx = (className) => `const a = <div className="${className}" />;`;
const err = (messageId) => ({ messageId });

const scratch = mkdtempSync(path.join(tmpdir(), "easyui-unknown-class-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const hostCss = path.join(scratch, "host.css");
writeFileSync(
  hostCss,
  `@theme {
  --color-brand: #123456;
  --color-brand-soft: #abcdef;
  --text-hero: 40px;
  --text-hero--line-height: 48px;
  --font-heading: serif;
}
@utility tag-*  { color: red; }
.ui-host-only { color: blue; }
`,
);

tester.run("easy-ui/no-unknown-class", noUnknownClass, {
  valid: [
    // 库自己的类(随包 css 里有)
    jsx("ui-stack ui-stack-sm ui-stack-md ui-stack-lg eui-table easy-lift"),
    // 已登记的 @theme 颜色,各颜色工具、方向、不透明度、变体
    jsx("bg-paper text-ink border-hairline border-t-hairline border-x-hairline-strong ring-action/40 outline-action divide-hairline"),
    jsx("md:hover:bg-paper-deep/50 group-hover:text-ink-soft data-[state=open]:bg-action aria-selected:bg-row-selected dark:!bg-paper"),
    jsx("from-paper via-paper-soft to-action/10 fill-ink stroke-ink-faint ring-offset-paper text-on-action bg-overlay-scrim"),
    // 默认色板与颜色关键字
    jsx("bg-red-500 text-slate-600/80 border-black bg-white/60 bg-transparent text-current fill-inherit"),
    // 非颜色取值:字号 / 对齐 / 换行、边框宽度与样式、背景尺寸与渐变、outline / ring 修饰
    jsx("text-sm text-2xl text-sm/6 text-left text-center text-wrap text-balance text-ellipsis text-shadow-lg text-caption text-body-plus text-stat text-page-title"),
    jsx("border border-2 border-t border-x-2 border-solid border-dashed border-collapse border-spacing-2 bg-none bg-cover bg-no-repeat bg-left-top bg-gradient-to-r bg-linear-to-r bg-clip-text"),
    jsx("ring ring-2 ring-inset ring-offset-2 outline outline-none outline-hidden outline-offset-2 outline-dashed divide-y divide-x-2 divide-y-reverse divide-solid stroke-2 stroke-none fill-none"),
    // 任意值 / 括号变量 / 任意属性 / 命名分组
    jsx("bg-[#fff] text-[13px] border-[var(--x)] bg-(--x) text-(length:--y) [&>svg]:size-4 [mask-type:luminance] group/ui-row peer-checked:bg-action"),
    // 常规工具类(不在颜色家族、不在关键字族)
    jsx("flex items-center justify-between gap-2 p-4 mt-2 -mt-1 !mt-2 mt-2! w-1/2 grid-cols-3 animate-spin transition-all grow container prose group peer"),
    // Tailwind 4 的逻辑方向边框与渐变 none
    jsx("border-bs border-be-2 border-bs-hairline border-be-solid from-none via-none to-none"),
    jsx("online contents truncate relative absolute uppercase font-display font-mono font-sans tabular first:mt-0 hover:underline"),
    // 动态模板:紧贴 ${} 的半截 token 不看;完整的照常查
    "const a = <div className={`ui-stack-${size} bg-${tone} text-ink ${x}-foo`} />;",
    'const a = <div className={`bg-${tone}`} />;',
    // 非类名工具的调用实参、变量、成员表达式都不看
    'const a = <div className={tr("bg-papper")} />;',
    "const a = <div className={styles.papper} />;",
    // xxxClassName 也是类名属性,同样规则;非类名属性不看
    'const a = <Table rowClassName="bg-paper" title="ui-nothing bg-papper" />;',
    // 登记选项:宿主 css 里的 @theme 颜色 / 字号 / 字体 / @utility / 类选择器,colors / known 选项
    { code: jsx("bg-brand text-brand-soft border-brand/50 ring-brand text-hero font-heading tag-new tag-x ui-host-only"), options: [{ css: [hostCss] }] },
    { code: jsx("bg-corporate text-corporate/80"), options: [{ colors: ["corporate"] }] },
    { code: jsx("ui-legacy-card eui-legacy-x my-widget"), options: [{ known: ["ui-legacy-card", "eui-legacy-*", "my-widget"] }] },
    // 整文件放行
    { code: jsx("bg-papper ui-nothing"), filename: "app/legacy/page.tsx", options: [{ allow: ["app/legacy/**"] }] },
    // 变体里的拼错不归本规则管(变体前缀整体剥掉),任意值里的内容更不管
    jsx("hover:bg-[url(https://example.com/a.png)]"),
  ],
  invalid: [
    // 库类
    { code: jsx("ui-stak"), errors: [err("unknownLibraryClass")] },
    { code: jsx("md:ui-stack-xl"), errors: [err("unknownLibraryClass")] },
    { code: jsx("eui-tabel flex"), errors: [err("unknownLibraryClass")] },
    { code: `const a = <div className={cn("ui-nothing", cond && "eui-nope")} />;`, errors: [err("unknownLibraryClass"), err("unknownLibraryClass")] },
    { code: `const a = <div className={\`ui-nothing \${x} flex\`} />;`, errors: [err("unknownLibraryClass")] },
    // 宿主 css 里没有的 ui-* 不因 css 选项里别的类而放行
    { code: jsx("ui-host-missing"), options: [{ css: [hostCss] }], errors: [err("unknownLibraryClass")] },
    // 未登记的颜色
    { code: jsx("bg-papper"), errors: [err("unknownColor")] },
    { code: jsx("text-inkk border-hairlin"), errors: [err("unknownColor"), err("unknownColor")] },
    { code: jsx("md:hover:bg-brand/50"), errors: [err("unknownColor")] },
    { code: jsx("ring-offset-nope outline-nope divide-nope from-nope via-nope to-nope fill-nope stroke-nope"), errors: Array(8).fill(err("unknownColor")) },
    { code: jsx("border-b-hairlin"), errors: [err("unknownColor")] },
    { code: jsx("bg-red text-slate"), errors: [err("unknownColor"), err("unknownColor")] },
    { code: `const a = <Table rowClassName={ok ? "bg-papper" : "bg-paper"} />;`, errors: [err("unknownColor")] },
    // 配置的 css 文件不存在:报一次配置错误(含解析后的路径),同一路径不重复报
    { code: "const a = 1;", options: [{ css: [path.join(scratch, "missing-once.css")] }], errors: [err("missingCss")] },
    // 宿主 css 里登记的颜色不等于别的名字也登记
    { code: jsx("bg-brandd"), options: [{ css: [hostCss] }], errors: [err("unknownColor")] },
    // 拼错的 Tailwind 工具类
    { code: jsx("justify-betwen"), errors: [err("misspelled")] },
    { code: jsx("item-center"), errors: [err("misspelled")] },
    { code: jsx("flex-column text-centre"), errors: [err("misspelled"), err("misspelled")] },
    { code: jsx("flex-grow flex-shrink"), errors: [err("misspelled"), err("misspelled")] },
    { code: jsx("relatve"), errors: [err("misspelled")] },
    { code: jsx("font-semi-bold"), errors: [err("misspelled")] },
    { code: jsx("overflow-hiden"), errors: [err("misspelled")] },
  ],
});

describe("classIssue 消息数据", () => {
  const registry = buildRegistry(undefined, REPO_ROOT);

  it("库类给出最近的类名", () => {
    expect(classIssue("ui-stak", registry)?.data.hint).toContain("ui-stack");
  });

  it("未登记颜色给出最近的颜色", () => {
    expect(classIssue("bg-papper", registry)?.data.hint).toContain("paper");
  });

  it("拼错给出正确写法", () => {
    expect(classIssue("justify-betwen", registry)?.data.suggestion).toBe("justify-between");
    expect(classIssue("text-centre", registry)?.data.suggestion).toBe("text-center");
    expect(classIssue("flex-grow", registry)?.data.suggestion).toBe("grow");
    expect(classIssue("flex-shrink", registry)?.data.suggestion).toBe("shrink");
  });

  it("nearMiss 对无连字符的短词、前后缀关系的词不下手(这些多半是宿主自己的类)", () => {
    expect(nearMiss("online")).toBeNull();
    expect(nearMiss("inlin")).toBeNull();
    expect(nearMiss("content")).toBeNull();
    expect(nearMiss("isolated")).toBeNull();
    expect(nearMiss("relatve")).toBe("relative");
  });
});

describe("登记表与随包 css 自动同步", () => {
  const srcDir = path.join(REPO_ROOT, "src");
  const cssOnDisk = readdirSync(srcDir, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".css"))
    .map((file) => path.join(srcDir, file))
    .sort();

  it("读的是 src 下的全部 css(新增 css 文件自动纳入)", () => {
    expect(libraryCssFiles()).toEqual(cssOnDisk);
    expect(cssOnDisk.length).toBeGreaterThanOrEqual(4);
  });

  it("ui-stack 的 sm / md / lg 档名齐全(与 FormGrid gap 对齐)", () => {
    const { classes } = libraryRegistry();
    for (const name of ["ui-stack", "ui-stack-sm", "ui-stack-md", "ui-stack-lg"]) expect(classes.has(name), name).toBe(true);
  });

  it("theme.css 里每个 @theme 颜色都被登记,且 bg-<颜色> 不报错", () => {
    const text = readFileSync(path.join(srcDir, "theme.css"), "utf8");
    const declared = [...text.matchAll(/^\s*--color-([\w-]+)\s*:/gm)].map((match) => match[1]);
    const registry = buildRegistry(undefined, REPO_ROOT);
    expect(declared.length).toBeGreaterThan(20);
    for (const name of declared) {
      expect(registry.colors.has(name), name).toBe(true);
      expect(classIssue(`bg-${name}`, registry), name).toBeNull();
    }
  });

  it("css 里每个 ui-* / eui-* 类选择器都被登记", () => {
    const registry = buildRegistry(undefined, REPO_ROOT);
    for (const file of cssOnDisk) {
      const names = [...scanCss(readFileSync(file, "utf8")).classes].filter((name) => /^e?ui-/.test(name));
      for (const name of names) expect(registry.libraryClasses.has(name), `${file}: ${name}`).toBe(true);
    }
  });

  it("新增一个 css 文件里的类、@theme 颜色,经 css 选项立刻被认(无需改任何清单)", () => {
    const dir = path.join(scratch, "fresh");
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "extra.css");
    writeFileSync(file, "@theme { --color-fresh: #fff; }\n.ui-fresh-thing { color: red; }\n");
    const registry = buildRegistry({ css: [file] }, scratch);
    expect(classIssue("bg-fresh", registry)).toBeNull();
    expect(classIssue("ui-fresh-thing", registry)).toBeNull();
    expect(classIssue("bg-fresh2", registry)?.messageId).toBe("unknownColor");
  });

  it("关掉默认色板的宿主:默认色板里的色阶不再放行", () => {
    const file = path.join(scratch, "reset.css");
    writeFileSync(file, "@theme { --color-*: initial; --color-brand: #000; }\n");
    const registry = buildRegistry({ css: [file] }, scratch);
    expect(classIssue("bg-red-500", registry)?.messageId).toBe("unknownColor");
    expect(classIssue("bg-brand", registry)).toBeNull();
    expect(classIssue("bg-white", registry)).toBeNull();
  });
});

describe("库自己的源码与陈列站零报错", () => {
  it("src / gallery 的 .tsx 里没有不存在的类名", async () => {
    const eslint = new ESLint({
      cwd: REPO_ROOT,
      overrideConfigFile: true,
      overrideConfig: [
        { ignores: ["**/node_modules/**", "**/dist/**", "**/.next/**"] },
        tseslint.configs.base,
        { files: ["**/*.{tsx,jsx}"], languageOptions: { parser: tsParser }, plugins: { [PLUGIN_NAME]: easyUiPlugin }, rules: { [CLASS_RULES[0]]: "error" } },
      ],
    });
    const results = await eslint.lintFiles(["src/**/*.tsx", "gallery/src/**/*.tsx"]);
    const problems = results.flatMap((result) =>
      result.messages.filter((message) => message.ruleId === CLASS_RULES[0]).map((message) => `${path.relative(REPO_ROOT, result.filePath)}:${message.line} ${message.message}`),
    );
    expect(problems).toEqual([]);
    expect(results.length).toBeGreaterThan(100);
  }, 120_000);
});

describe("接线", () => {
  async function ruleLevel(rel, overrideConfig) {
    const eslint = overrideConfig ? new ESLint({ cwd: REPO_ROOT, overrideConfigFile: true, overrideConfig }) : new ESLint({ cwd: REPO_ROOT });
    const config = await eslint.calculateConfigForFile(rel);
    return config?.rules?.[CLASS_RULES[0]]?.[0];
  }

  it("共享片段在宿主 .tsx / .jsx 上开 error,不碰 .ts", async () => {
    const classOnly = smells.filter((block) => block.name === "easyui/smells/class");
    expect(classOnly).toHaveLength(1);
    expect(await ruleLevel("app/page.tsx", classOnly)).toBe(2);
    expect(await ruleLevel("app/page.jsx", classOnly)).toBe(2);
    expect(await ruleLevel("lib/util.ts", classOnly)).toBeUndefined();
  });

  it("EasyUI 自己的 src 也受检(库代码同样不许写不存在的类)", async () => {
    expect(await ruleLevel("src/primitives/stat-card.tsx")).toBe(2);
  });
});
