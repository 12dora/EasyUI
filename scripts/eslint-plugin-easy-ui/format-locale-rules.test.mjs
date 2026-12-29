/**
 * easy-ui 格式化 / 语言路径类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * no-raw-format:toLocale*String / Intl.*Format(带不带 new)/ dayjs 链上的 .format 必报,
 * 其它根上的 .format、dayjs.duration 不报;allow 与 dayjsNames 选项生效。
 * no-hardcoded-locale-path:字符串 / 模板首段 / JSX 属性里以 /<locale> 开头的路径必报,
 * 部分匹配与 import 路径不报;测试文件默认放行,可经 allow 覆盖,locales 可配。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { FORMAT_RULES, easyUiPlugin } from "./index.mjs";
import { DEFAULT_ALLOW, localePathPattern, noHardcodedLocalePath } from "./no-hardcoded-locale-path.mjs";
import { noRawFormat } from "./no-raw-format.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const tsTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    ecmaVersion: "latest",
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const locale = (name) => ({ messageId: "rawLocale", data: { name } });
const intl = (name) => ({ messageId: "rawIntl", data: { name } });
const dayjsFormat = { messageId: "rawDayjs" };

tester.run("easy-ui/no-raw-format", noRawFormat, {
  valid: [
    // 统一入口
    `import { formatDate, formatMoney } from "@easy-enterprise/ui/format"; formatDate(d); formatMoney(n);`,
    // 其它根上的 .format 不管
    `const s = formatter.format(value);`,
    `const s = new Intl.ListFormat("zh").format(items);`,
    `const s = moment(x).format("YYYY");`,
    `const s = util.format("%s", x);`,
    `const s = "abc".format();`,
    // dayjs 链上没有调用 / dayjs.duration 不是日期格式化
    `const s = dayjs.format();`,
    `const s = dayjs.duration(ms).format("HH:mm");`,
    // dayjs 只出现在实参里
    `const s = wrap(dayjs(x)).format();`,
    // resolvedOptions() 只读环境默认值,不格式化
    `const d = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;`,
    `const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;`,
    `const tz = new Intl.DateTimeFormat()?.resolvedOptions().timeZone;`,
    // 其它 Intl 构造器 / 只引用不构造
    `const c = new Intl.Collator("zh");`,
    `const F = Intl.NumberFormat;`,
    // 名字相近但不是被禁方法
    `const s = x.toLocaleUpperCase();`,
    `const s = x.toString();`,
    // 计算键拿不到名字
    `const s = x[name]();`,
    // allow:整文件放行
    { code: `const s = d.toLocaleString();`, filename: "src/legacy/old.js", options: [{ allow: ["src/legacy/**"] }] },
    // 不在 dayjsNames 里的别名不报(默认 + 自定义都不含)
    { code: `const s = d(x).format();`, options: [{ dayjsNames: ["dayjs"] }] },
  ],
  invalid: [
    { code: `const s = d.toLocaleString();`, errors: [locale("toLocaleString")] },
    { code: `const s = n.toLocaleString("zh-CN", { style: "currency", currency: "CNY" });`, errors: [locale("toLocaleString")] },
    { code: `const s = d.toLocaleDateString();`, errors: [locale("toLocaleDateString")] },
    { code: `const s = d.toLocaleTimeString("zh-CN");`, errors: [locale("toLocaleTimeString")] },
    { code: `const s = new Date().toLocaleDateString();`, errors: [locale("toLocaleDateString")] },
    { code: `const s = Number(x).toLocaleString();`, errors: [locale("toLocaleString")] },
    { code: `const s = d?.toLocaleString();`, errors: [locale("toLocaleString")] },
    { code: `const s = d["toLocaleString"]();`, errors: [locale("toLocaleString")] },
    // Intl:带 new / 不带 new / globalThis 前缀
    { code: `const f = new Intl.DateTimeFormat("zh-CN");`, errors: [intl("DateTimeFormat")] },
    { code: `const f = new Intl.NumberFormat("zh-CN", { style: "percent" });`, errors: [intl("NumberFormat")] },
    { code: `const f = new Intl.RelativeTimeFormat("zh");`, errors: [intl("RelativeTimeFormat")] },
    { code: `const f = Intl.DateTimeFormat("zh-CN");`, errors: [intl("DateTimeFormat")] },
    { code: `const f = Intl.NumberFormat("zh-CN");`, errors: [intl("NumberFormat")] },
    { code: `const f = Intl.RelativeTimeFormat("zh");`, errors: [intl("RelativeTimeFormat")] },
    { code: `const s = new Intl.NumberFormat("zh").format(n);`, errors: [intl("NumberFormat")] },
    // formatToParts 会格式化,照报;resolvedOptions 以外的成员访问也照报
    { code: `const p = new Intl.DateTimeFormat("zh").formatToParts(d);`, errors: [intl("DateTimeFormat")] },
    { code: `const f = new Intl.NumberFormat("zh").format;`, errors: [intl("NumberFormat")] },
    { code: `const f = new globalThis.Intl.DateTimeFormat("zh");`, errors: [intl("DateTimeFormat")] },
    // dayjs 链
    { code: `const s = dayjs(x).format("YYYY-MM-DD");`, errors: [dayjsFormat] },
    { code: `const s = dayjs().format();`, errors: [dayjsFormat] },
    { code: `const s = dayjs(x).tz(z).format("HH:mm");`, errors: [dayjsFormat] },
    { code: `const s = dayjs(x).add(1, "day").startOf("day").format();`, errors: [dayjsFormat] },
    { code: `const s = dayjs.tz(x, z).format();`, errors: [dayjsFormat] },
    { code: `const s = dayjs.utc(x).format();`, errors: [dayjsFormat] },
    { code: `const s = dayjs(x)?.format();`, errors: [dayjsFormat] },
    // dayjsNames 选项:自定义别名,且替换默认名单
    { code: `const s = d(x).format();`, options: [{ dayjsNames: ["d"] }], errors: [dayjsFormat] },
    { code: `const s = moment(x).format();`, options: [{ dayjsNames: ["dayjs", "moment"] }], errors: [dayjsFormat] },
    // allow 只放行匹配的文件
    {
      code: `const s = d.toLocaleString();`,
      filename: "src/pages/new.js",
      options: [{ allow: ["src/legacy/**"] }],
      errors: [locale("toLocaleString")],
    },
    // 同一语句多处各报各的
    {
      code: `const s = d.toLocaleDateString() + dayjs(x).format();`,
      errors: [locale("toLocaleDateString"), dayjsFormat],
    },
  ],
});

tsTester.run("easy-ui/no-raw-format (typescript)", noRawFormat, {
  valid: [`const s = (formatter as Intl.ListFormat).format(items);`],
  invalid: [
    { code: `const s = (d as Date).toLocaleString();`, errors: [locale("toLocaleString")] },
    { code: `const s = dayjs(x)!.format();`, errors: [dayjsFormat] },
    { code: `const s = (dayjs(x) as Dayjs).format();`, errors: [dayjsFormat] },
  ],
});

const hardcoded = (name) => ({ messageId: "hardcodedLocale", data: { locale: name } });

tester.run("easy-ui/no-hardcoded-locale-path", noHardcodedLocalePath, {
  valid: [
    // 统一入口
    `const href = localeHref(locale, "/orders");`,
    // 没有语言前缀 / 部分匹配
    `const a = "/orders";`,
    `const a = "/english";`,
    `const a = "/en-gb-x/orders";`,
    `const a = "/entry";`,
    `const a = "/zh-CNx";`,
    `const a = "en/orders";`,
    `const a = "/orders/en";`,
    // 默认 locales 之外(可经 locales 选项追加)
    `const a = "/fr/orders";`,
    // 模板:locale 后直接接表达式无法判断边界
    "const a = `/en${suffix}`;",
    "const a = `${base}/en/orders`;",
    "const a = `/orders/${id}`;",
    // import / export / require 的模块路径
    `import x from "/en/mod.js";`,
    `export * from "/en/mod.js";`,
    `export { y } from "/zh-CN/mod.js";`,
    `const m = await import("/en/mod.js");`,
    `const m = require("/en/mod.js");`,
    // 测试文件默认放行
    { code: `await page.goto("/zh-CN/orders");`, filename: "src/orders.test.js" },
    { code: `await page.goto("/en/orders");`, filename: "src/orders.spec.js" },
    { code: `await page.goto("/en/orders");`, filename: "e2e/orders.js" },
    { code: `await page.goto("/en/orders");`, filename: "apps/web/e2e/login/flow.js" },
    { code: `await page.goto("/en/orders");`, filename: "tests/orders.js" },
    // allow 自定义整体替换默认
    { code: `const a = "/en/x";`, filename: "src/legacy/a.js", options: [{ allow: ["src/legacy/**"] }] },
    // locales 选项:不在自定义名单里的不报
    { code: `const a = "/zh-CN/x";`, options: [{ locales: ["fr"] }] },
    { code: `const a = "/en/x";`, options: [{ locales: [] }] },
  ],
  invalid: [
    { code: `const a = "/zh-CN/orders";`, errors: [hardcoded("zh-CN")] },
    { code: `const a = "/en/orders";`, errors: [hardcoded("en")] },
    { code: `const a = "/en-US/orders";`, errors: [hardcoded("en-US")] },
    { code: `const a = "/zh-TW/orders";`, errors: [hardcoded("zh-TW")] },
    // 结束 / ? / # 都算边界
    { code: `const a = "/en";`, errors: [hardcoded("en")] },
    { code: `const a = "/en?tab=1";`, errors: [hardcoded("en")] },
    { code: `const a = "/en#top";`, errors: [hardcoded("en")] },
    { code: `const a = "/en/";`, errors: [hardcoded("en")] },
    // 模板首段
    { code: "const a = `/en/orders/${id}`;", errors: [hardcoded("en")] },
    { code: "const a = `/zh-CN`;", errors: [hardcoded("zh-CN")] },
    { code: "const a = `/en?q=${q}`;", errors: [hardcoded("en")] },
    // JSX 属性字符串 / 表达式容器
    { code: `const a = <Link href="/en/orders" />;`, errors: [hardcoded("en")] },
    { code: `const a = <a href={"/zh-CN/orders"} />;`, errors: [hardcoded("zh-CN")] },
    { code: "const a = <a href={`/zh-CN/orders/${id}`} />;", errors: [hardcoded("zh-CN")] },
    // 常见调用位置
    { code: `router.push("/en/orders");`, errors: [hardcoded("en")] },
    { code: `redirect("/zh-CN/login");`, errors: [hardcoded("zh-CN")] },
    // 测试文件之外的 e2e 相似名不放行
    { code: `const a = "/en/x";`, filename: "src/pages/latest.js", errors: [hardcoded("en")] },
    // allow: [] 连测试也检查
    { code: `const a = "/en/x";`, filename: "src/orders.test.js", options: [{ allow: [] }], errors: [hardcoded("en")] },
    // allow 替换默认:测试文件不再放行
    {
      code: `const a = "/en/x";`,
      filename: "src/orders.test.js",
      options: [{ allow: ["src/legacy/**"] }],
      errors: [hardcoded("en")],
    },
    // locales 选项追加 / 替换
    { code: `const a = "/fr/orders";`, options: [{ locales: ["fr", "en"] }], errors: [hardcoded("fr")] },
    { code: `const a = "/ja-JP/x";`, options: [{ locales: ["ja-JP"] }], errors: [hardcoded("ja-JP")] },
    // 一行里的多处各报各的
    { code: `const a = ["/en/a", "/zh-CN/b"];`, errors: [hardcoded("en"), hardcoded("zh-CN")] },
  ],
});

tsTester.run("easy-ui/no-hardcoded-locale-path (typescript)", noHardcodedLocalePath, {
  valid: [`import type { X } from "/en/types";`, `import fs = require("/en/fs");`, `type T = import("/en/mod").X;`],
  invalid: [
    { code: `const a: string = "/en/orders" as const;`, errors: [hardcoded("en")] },
    { code: `const a = ["/zh-CN/orders"] as string[];`, errors: [hardcoded("zh-CN")] },
  ],
});

describe("localePathPattern / 默认值 / 插件注册", () => {
  it("pattern:转义特殊字符,空名单返回 undefined", () => {
    expect(localePathPattern([])).toBeUndefined();
    const pattern = localePathPattern(["a.b"]);
    expect(pattern?.test("/a.b/x")).toBe(true);
    expect(pattern?.test("/aXb/x")).toBe(false);
  });

  it("默认放行测试 / spec / e2e / tests", () => {
    expect(DEFAULT_ALLOW).toEqual(["**/*.test.*", "**/*.spec.*", "**/e2e/**", "**/tests/**"]);
  });

  it("两条规则注册在 easy-ui 插件里并出现在 FORMAT_RULES", () => {
    expect(FORMAT_RULES).toEqual(["easy-ui/no-raw-format", "easy-ui/no-hardcoded-locale-path"]);
    expect(easyUiPlugin.rules["no-raw-format"]).toBe(noRawFormat);
    expect(easyUiPlugin.rules["no-hardcoded-locale-path"]).toBe(noHardcodedLocalePath);
  });
});
