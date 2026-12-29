/**
 * easy-ui 插件规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * 盯两件事:该报的手写表面 / 像素微调一定报(含 cn()、模板串、变体前缀),
 * 不该报的(组件 token、缺一个要素的类名、变量里的类名)一定不报 —— 误报会被宿主基线吸收,
 * 但会把"用 Card"的提示稀释成噪声。
 */
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { noAdhocCard } from "./no-adhoc-card.mjs";
import { noArbitraryTypeSpacing } from "./no-arbitrary-type-spacing.mjs";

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

const adhoc = [{ messageId: "adhocCard" }];

tester.run("easy-ui/no-adhoc-card", noAdhocCard, {
  valid: [
    `const a = <Card padding="sm">x</Card>;`,
    // 缺一个要素:只有圆角 + 边框(输入框、标签)
    `const a = <div className="rounded-md border border-hairline px-2" />;`,
    // 缺边框:圆角 + 底色
    `const a = <div className="rounded-lg bg-paper p-4" />;`,
    // 显式取消的值不算
    `const a = <div className="rounded-none border bg-paper" />;`,
    `const a = <div className="rounded-lg border-0 shadow-card" />;`,
    `const a = <div className="rounded-lg border shadow-none" />;`,
    // 非 className 属性 / 变量里的类名追不到
    `const a = <div title="rounded-lg border bg-paper" />;`,
    `const a = <div className={surfaceClass} />;`,
  ],
  invalid: [
    { code: `const a = <section className="rounded-lg border border-hairline bg-paper p-4" />;`, errors: adhoc },
    { code: `const a = <div className="rounded-[var(--radius-surface)] border shadow-card" />;`, errors: adhoc },
    { code: `const a = <div className={cn("rounded-xl border", active ? "bg-paper" : "bg-muted")} />;`, errors: adhoc },
    { code: "const a = <div className={`rounded border ${tone} md:shadow-sm`} />;", errors: adhoc },
    { code: `const a = <Panel bodyClassName="rounded-md border-2 bg-paper/80" />;`, errors: adhoc },
    { code: `const a = <div className={clsx({ "rounded-lg border": true }, "shadow-card")} />;`, errors: adhoc },
  ],
});

const px = (token) => ({ messageId: "arbitraryPx", data: { token } });

tester.run("easy-ui/no-arbitrary-type-spacing", noArbitraryTypeSpacing, {
  valid: [
    `const a = <span className="text-caption mt-1 pt-2 top-0" />;`,
    // rem / 百分比 / 变量值不是像素微调
    `const a = <span className="text-[0.8rem] mt-[2%] top-[var(--offset)]" />;`,
    // 只禁上下内边距:左右的不在口径里
    `const a = <span className="px-[6px] pl-[3px]" />;`,
    // 宽高等其他任意值不管
    `const a = <span className="w-[120px] h-[30px] min-h-[30px]" />;`,
    `const a = <span className={size} />;`,
  ],
  invalid: [
    { code: `const a = <span className="text-[13px] font-medium" />;`, errors: [px("text-[13px]")] },
    { code: `const a = <span className="mt-[3px] -mb-[1.5px]" />;`, errors: [px("mt-[3px]"), px("-mb-[1.5px]")] },
    { code: `const a = <span className="m-[-2px] mx-[4px]" />;`, errors: [px("m-[-2px]"), px("mx-[4px]")] },
    { code: `const a = <span className="pt-[5px] p-[10px]" />;`, errors: [px("pt-[5px]"), px("p-[10px]")] },
    { code: `const a = <span className="md:top-[2px] -top-[1px]" />;`, errors: [px("md:top-[2px]"), px("-top-[1px]")] },
    { code: `const a = <span className={cn("hover:!text-[11px]", "py-1")} />;`, errors: [px("hover:!text-[11px]")] },
    { code: "const a = <Tag rootClassName={`mb-[2px] ${x}`} />;", errors: [px("mb-[2px]")] },
  ],
});
