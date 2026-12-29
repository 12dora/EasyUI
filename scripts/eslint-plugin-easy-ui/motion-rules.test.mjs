/**
 * easy-ui 动效类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * 盯三件事:直引动画库(含子路径、require、动态 import)必报而类型引入不报;
 * 页面容器上的 key 必报而 .map 列表项不报;布局属性动画(对象字面量 + 类名)必报而
 * opacity / transform 不报。allow 选项按文件 glob 整文件放行。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { globToRegExp } from "./allow-globs.mjs";
import { noContainerKeyRemount } from "./no-container-key-remount.mjs";
import { noDirectMotionImport } from "./no-direct-motion-import.mjs";
import { noLayoutAnimation } from "./no-layout-animation.mjs";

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

const direct = (source) => ({ messageId: "directMotion", data: { source } });

tester.run("easy-ui/no-direct-motion-import", noDirectMotionImport, {
  valid: [
    `import { Reveal } from "@easy-enterprise/ui/primitives";`,
    // 同前缀但不是动画库
    `import { x } from "motion-utils";`,
    `import { y } from "react-spring-lite";`,
    // 非字符串 / 变量形式的 require 追不到
    `const m = require(name);`,
    // allow:整文件放行
    { code: `import { motion } from "motion/react";`, filename: "src/legacy/old-page.js", options: [{ allow: ["src/legacy/**"] }] },
    { code: `import { motion } from "framer-motion";`, filename: "src/a/b/legacy.js", options: [{ allow: ["**/legacy.js"] }] },
  ],
  invalid: [
    { code: `import { motion } from "motion/react";`, errors: [direct("motion/react")] },
    { code: `import { motion } from "motion";`, errors: [direct("motion")] },
    { code: `import { motion } from "framer-motion";`, errors: [direct("framer-motion")] },
    { code: `import { animated } from "react-spring";`, errors: [direct("react-spring")] },
    { code: `import { useSpring } from "@react-spring/web";`, errors: [direct("@react-spring/web")] },
    { code: `import "framer-motion/dom";`, errors: [direct("framer-motion/dom")] },
    { code: `export { motion } from "motion/react";`, errors: [direct("motion/react")] },
    { code: `export * from "motion/react";`, errors: [direct("motion/react")] },
    { code: `const m = await import("motion/react");`, errors: [direct("motion/react")] },
    { code: `const m = require("framer-motion");`, errors: [direct("framer-motion")] },
    // allow 只放行匹配的文件
    {
      code: `import { motion } from "motion/react";`,
      filename: "src/pages/new-page.js",
      options: [{ allow: ["src/legacy/**"] }],
      errors: [direct("motion/react")],
    },
  ],
});

const tsTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    ecmaVersion: "latest",
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

tsTester.run("easy-ui/no-direct-motion-import (type-only)", noDirectMotionImport, {
  valid: [
    `import type { Variants } from "motion/react";`,
    `import { type Variants, type Transition } from "motion/react";`,
    `export type { Variants } from "motion/react";`,
  ],
  invalid: [
    // 混着值说明符就有运行时依赖
    { code: `import { type Variants, motion } from "motion/react";`, errors: [direct("motion/react")] },
  ],
});

const keyed = (name) => ({ messageId: "containerKey", data: { name } });

tester.run("easy-ui/no-container-key-remount", noContainerKeyRemount, {
  valid: [
    `const a = <ListPageTemplate title="x" />;`,
    // 普通元素 / 非容器组件上的 key 不管
    `const a = <div key={id} />;`,
    `const a = <Row key={id} />;`,
    // 列表渲染的 key 是 React 要求的
    `const a = items.map((item) => <PageHeader key={item.id} title={item.name} />);`,
    `const a = items.map((item) => { return <TabSwitch key={item.id} />; });`,
    `const a = items.flatMap((item) => (item.ok ? <DataRegion key={item.id} /> : null));`,
    // Children.map / Array.from 的逐项回调
    `const a = Children.map(children, (child) => <PageHeader key={child.key} />);`,
    `const a = React.Children.map(children, (child) => <PageHeader key={child.key} />);`,
    `const a = Array.from(items, (item) => <TabSwitch key={item.id} />);`,
    // 同文件声明、按名字传给 .map 的渲染函数
    `function renderRow(item) { return <PageHeader key={item.id} />; }\nconst a = items.map(renderRow);`,
    `const renderRow = (item) => <PageHeader key={item.id} />;\nconst a = items.map(renderRow);`,
    `const renderRow = function (item) { return <DataRegion key={item.id} />; };\nconst a = items.flatMap(renderRow);`,
    // 组件不在名单里,可经 components 选项追加
    `const a = <MyPage key={id} />;`,
    // allow
    { code: `const a = <AppShell key={locale} />;`, filename: "app/legacy/shell.js", options: [{ allow: ["app/legacy/**"] }] },
  ],
  invalid: [
    { code: `const a = <ListPageTemplate key={tab} />;`, errors: [keyed("ListPageTemplate")] },
    { code: `const a = <DetailPageTemplate key="a" title="x" />;`, errors: [keyed("DetailPageTemplate")] },
    { code: `const a = <WorkbenchTemplate key={1} />;`, errors: [keyed("WorkbenchTemplate")] },
    { code: `const a = <SettingsPageTemplate key={1} />;`, errors: [keyed("SettingsPageTemplate")] },
    { code: `const a = <FormPageTemplate key={1} />;`, errors: [keyed("FormPageTemplate")] },
    { code: `const a = <AppShell key={locale}>x</AppShell>;`, errors: [keyed("AppShell")] },
    { code: `const a = <TabSwitch key={tab} />;`, errors: [keyed("TabSwitch")] },
    { code: `const a = <DataRegion key={query} />;`, errors: [keyed("DataRegion")] },
    { code: `const a = <KeepPreviousFrame key={query} />;`, errors: [keyed("KeepPreviousFrame")] },
    { code: `const a = <PageHeader key={id} />;`, errors: [keyed("PageHeader")] },
    { code: `const a = <ui.PageHeader key={id} />;`, errors: [keyed("PageHeader")] },
    // 不在 .map 回调直接产出的位置:嵌在别的 JSX 里仍然是重挂载
    { code: `const a = items.map((item) => <div><PageHeader key={item.id} /></div>);`, errors: [keyed("PageHeader")] },
    // 不是列表方法的回调
    { code: `const a = items.forEach((item) => <PageHeader key={item.id} />);`, errors: [keyed("PageHeader")] },
    // 渲染函数没被当作列表回调用过:只是普通组件
    { code: `function Page() { return <PageHeader key={id} />; }`, errors: [keyed("PageHeader")] },
    { code: `const renderRow = (item) => <PageHeader key={item.id} />;\nrenderRow(x);`, errors: [keyed("PageHeader")] },
    // 回调变量在别处声明(不是同文件函数)无从判断,仍报
    { code: `const a = items.map((item) => <PageHeader key={item.id} />, other).forEach((x) => <PageHeader key={x} />);`, errors: [keyed("PageHeader")] },
    { code: `const a = <MyPage key={id} />;`, options: [{ components: ["MyPage"] }], errors: [keyed("MyPage")] },
  ],
});

const prop = (name) => ({ messageId: "layoutProp", data: { name } });
const styled = (value) => ({ messageId: "layoutStyleTransition", data: { value } });
const trans = (token) => ({ messageId: "layoutTransition", data: { token } });

tester.run("easy-ui/no-layout-animation", noLayoutAnimation, {
  valid: [
    // opacity / transform 是合规出入场
    `const a = <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} />;`,
    `const a = <m.div transition={{ duration: 0.2 }} whileHover={{ scale: 1.02 }} />;`,
    // 变量 / 字符串值追不到
    `const a = <m.div animate={state} initial="hidden" />;`,
    // 非 motion props 上的 width 不管
    `const a = <img width={10} style={{ width: 10 }} />;`,
    // 合规的 transition 工具类
    `const a = <div className="transition-colors transition-opacity transition-transform transition-shadow transition-none" />;`,
    `const a = <div className="transition-[opacity,transform] transition-[color,background-color]" />;`,
    `const a = <div className={size} />;`,
    // 含 width 字样但不是 transition 属性
    `const a = <div className="w-[120px] max-h-[30px]" />;`,
    // 内联 style:合规的过渡属性 / 非 transition 键 / 变量值
    `const a = <div style={{ transition: "opacity .2s, transform .2s", height: 10 }} />;`,
    `const a = <div style={{ transition: "background-color .2s ease-in-out" }} />;`,
    `const a = <div style={{ transitionProperty: "color, box-shadow" }} />;`,
    `const a = <div style={{ transition: value }} />;`,
    `const a = <div style={{ transition: "none" }} />;`,
    {
      code: `const a = <div className="transition-all" />;`,
      filename: "src/legacy/a.js",
      options: [{ allow: ["src/legacy/**"] }],
    },
  ],
  invalid: [
    { code: `const a = <m.div animate={{ height: 0 }} />;`, errors: [prop("height")] },
    { code: `const a = <m.div initial={{ width: 0, opacity: 0 }} />;`, errors: [prop("width")] },
    { code: `const a = <m.div exit={{ marginTop: -8 }} />;`, errors: [prop("marginTop")] },
    { code: `const a = <m.div whileHover={{ paddingLeft: 4 }} />;`, errors: [prop("paddingLeft")] },
    { code: `const a = <m.div animate={{ "margin-bottom": 4, top: 0 }} />;`, errors: [prop("margin-bottom"), prop("top")] },
    { code: `const a = <m.div animate={{ left: 0, right: 0, bottom: 0 }} />;`, errors: [prop("left"), prop("right"), prop("bottom")] },
    { code: `const a = <m.div transition={{ height: { duration: 0.3 } }} />;`, errors: [prop("height")] },
    { code: `const a = <m.div animate={{ maxHeight: 200, padding: 4, margin: 0 }} />;`, errors: [prop("maxHeight"), prop("padding"), prop("margin")] },
    { code: `const a = <div style={{ transition: "height .2s" }} />;`, errors: [styled("height .2s")] },
    { code: `const a = <div style={{ transition: "opacity .2s, margin-top .2s ease" }} />;`, errors: [styled("opacity .2s, margin-top .2s ease")] },
    { code: `const a = <div style={{ transition: "all 0.3s" }} />;`, errors: [styled("all 0.3s")] },
    { code: `const a = <div style={{ transitionProperty: "width, color" }} />;`, errors: [styled("width, color")] },
    { code: "const a = <div style={{ transition: `max-height ${ms}ms` }} />;", errors: [styled("max-height")] },
    { code: `const a = <div style={{ transition: open ? "left .2s" : "right .2s" }} />;`, errors: [styled("left .2s"), styled("right .2s")] },
    { code: `const a = <div className="transition-all duration-200" />;`, errors: [trans("transition-all")] },
    { code: `const a = <div className="hover:transition-all" />;`, errors: [trans("hover:transition-all")] },
    { code: `const a = <div className="transition-[height]" />;`, errors: [trans("transition-[height]")] },
    { code: `const a = <div className="transition-[opacity,width]" />;`, errors: [trans("transition-[opacity,width]")] },
    { code: `const a = <div className="md:transition-[margin-top,opacity]" />;`, errors: [trans("md:transition-[margin-top,opacity]")] },
    { code: `const a = <div className="transition-[padding_200ms]" />;`, errors: [trans("transition-[padding_200ms]")] },
    { code: `const a = <div className={cn("p-2", open && "transition-[max-height]")} />;`, errors: [trans("transition-[max-height]")] },
    { code: "const a = <Panel bodyClassName={`transition-[left,top] ${x}`} />;", errors: [trans("transition-[left,top]")] },
    {
      code: `const a = <div className="transition-all" />;`,
      filename: "src/pages/a.js",
      options: [{ allow: ["src/legacy/**"] }],
      errors: [trans("transition-all")],
    },
  ],
});

tsTester.run("easy-ui/no-layout-animation (ts)", noLayoutAnimation, {
  valid: [`const a = <m.div animate={{ opacity: 1 } as Target} />;`],
  invalid: [
    { code: `const a = <m.div animate={{ ...base, height: 1 } as Target} />;`, filename: "a.tsx", errors: [prop("height")] },
  ],
});

describe("allow glob", () => {
  it("`**` 跨目录且可为空,`*` 不跨目录,`?` 单字符", () => {
    expect(globToRegExp("src/**/legacy.tsx").test("src/legacy.tsx")).toBe(true);
    expect(globToRegExp("src/**/legacy.tsx").test("src/a/b/legacy.tsx")).toBe(true);
    expect(globToRegExp("src/*.tsx").test("src/a/b.tsx")).toBe(false);
    expect(globToRegExp("src/*.tsx").test("src/b.tsx")).toBe(true);
    expect(globToRegExp("src/a?.tsx").test("src/ab.tsx")).toBe(true);
    expect(globToRegExp("legacy/**").test("legacy/x/y.tsx")).toBe(true);
    expect(globToRegExp("a.b/**").test("axb/c")).toBe(false);
  });
});
