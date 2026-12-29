/**
 * easy-ui/no-raw-disclosure 与 easy-ui/no-raw-motion-duration 规则单测。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { noRawDisclosure } from "./no-raw-disclosure.mjs";
import { noRawMotionDuration } from "./no-raw-motion-duration.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    ecmaVersion: "latest",
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const rawDisclosure = { messageId: "rawDisclosure" };
const rawDetails = { messageId: "rawDetails" };

tester.run("easy-ui/no-raw-disclosure", noRawDisclosure, {
  valid: [
    // 合规:使用 Disclosure / CollapseReveal
    `const a = <Disclosure title="明细"><p>内容</p></Disclosure>;`,
    `const a = (<div><button aria-expanded={open} onClick={toggle}>明细</button><CollapseReveal open={open}><p>内容</p></CollapseReveal></div>);`,
    // 弹层 / 菜单 / 组合框豁免
    `const a = (<div><button aria-expanded={open} aria-haspopup="menu" onClick={toggle}>菜单</button>{open && <ul><li>项</li></ul>}</div>);`,
    `const a = (<div><button aria-expanded={open} aria-haspopup="true" onClick={toggle}>浮层</button>{open && <div>内容</div>}</div>);`,
    `const a = (<div><button aria-expanded={open} aria-haspopup onClick={toggle}>浮层</button>{open && <div>内容</div>}</div>);`,
    `const a = (<div><div role="combobox" aria-expanded={open} />{open && <ul />}</div>);`,
    `const a = (<div><button role="tab" aria-expanded={open} />{open && <div />}</div>);`,
    // 内容已是浮层或折叠原语
    `const a = (<div><button aria-expanded={open}>浮层</button>{open && <PopoverSurface>内容</PopoverSurface>}</div>);`,
    `const a = (<div><button aria-expanded={open}>浮层</button>{open && <AnchoredPopover open={open}>内容</AnchoredPopover>}</div>);`,
    // 不相关的条件变量
    `const a = (<div><button aria-expanded={open}>开关</button>{ready && <div>无关</div>}</div>);`,
    // allow 选项整文件放行
    {
      code: `const a = <details><summary>标题</summary><p>内容</p></details>;`,
      filename: "src/legacy/faq.tsx",
      options: [{ allow: ["src/legacy/**"] }],
    },
  ],
  invalid: [
    // 原生 <details>
    {
      code: `const a = <details><summary>标题</summary><p>内容</p></details>;`,
      errors: [rawDetails],
    },
    // 同级 {open && ...}
    {
      code: `const a = (<div><button aria-expanded={open} onClick={toggle}>详情</button>{open && <div>明细</div>}</div>);`,
      errors: [rawDisclosure],
    },
    // 同级 {open ? ... : null}
    {
      code: `const a = (<div><button aria-expanded={open} onClick={toggle}>详情</button>{open ? <div>明细</div> : null}</div>);`,
      errors: [rawDisclosure],
    },
    // 取反 {!open ? null : ...}
    {
      code: `const a = (<div><button aria-expanded={open} onClick={toggle}>详情</button>{!open ? null : <div>明细</div>}</div>);`,
      errors: [rawDisclosure],
    },
    // 成员表达式 fold.open
    {
      code: `const a = (<div><button aria-expanded={fold.open}>展开</button>{fold.open && <section>正文</section>}</div>);`,
      errors: [rawDisclosure],
    },
    // 按钮在标题行包装 div 里,内容紧跟在标题行后
    {
      code: `const a = (<div><div className="flex"><button aria-expanded={open}>标题</button><span>操作</span></div>{open && <div>正文</div>}</div>);`,
      errors: [rawDisclosure],
    },
    // allow 只放行匹配的文件
    {
      code: `const a = (<div><button aria-expanded={open}>标题</button>{open && <div>正文</div>}</div>);`,
      filename: "app/orders/page.tsx",
      options: [{ allow: ["app/legacy/**"] }],
      errors: [rawDisclosure],
    },
  ],
});

const rawDuration = (token) => ({ messageId: "rawDuration", data: { token } });
const transAll = (token) => ({ messageId: "transitionAll", data: { token } });

tester.run("easy-ui/no-raw-motion-duration", noRawMotionDuration, {
  valid: [
    // 使用动效 token
    `const a = <div className="transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)]" />;`,
    `const a = <div className="transition-opacity duration-[var(--duration-base)]" />;`,
    `const a = <div className="transition-colors duration-[var(--duration-page)]" />;`,
    `const a = <div className="transition-none duration-0" />;`,
    // 非时长类
    `const a = <div className="transition-colors opacity-80" />;`,
    // allow 选项整文件放行
    {
      code: `const a = <div className="transition-all duration-200" />;`,
      filename: "app/legacy/panel.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
  ],
  invalid: [
    { code: `const a = <div className="transition-transform duration-150" />;`, errors: [rawDuration("duration-150")] },
    { code: `const a = <div className="transition-opacity duration-200" />;`, errors: [rawDuration("duration-200")] },
    { code: `const a = <div className="hover:duration-300" />;`, errors: [rawDuration("hover:duration-300")] },
    { code: `const a = <div className="duration-[200ms]" />;`, errors: [rawDuration("duration-[200ms]")] },
    { code: `const a = <div className="transition-all" />;`, errors: [transAll("transition-all")] },
    { code: `const a = <div className="md:transition-all duration-300" />;`, errors: [transAll("md:transition-all"), rawDuration("duration-300")] },
    { code: `const a = <div className={cn("p-2", open && "duration-200")} />;`, errors: [rawDuration("duration-200")] },
  ],
});
