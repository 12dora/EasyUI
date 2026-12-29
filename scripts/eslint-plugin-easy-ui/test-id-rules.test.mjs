/**
 * easy-ui 测试约定类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * require-data-test-id:原生 button / a[href] / input / select / textarea、role=button 等、
 * 默认组件名单(Button / GuardedButton / GuardedLink / Link / IconButton)缺 data-test-id 与 testId 必报;
 * 名单里的 EasyUI 组件写原生 data-test-id 报 nativeTestId(只认 testId);
 * 有锚点(原生元素 / Link 只认 data-test-id,EasyUI 组件写 testId)、JSX 展开、aria-hidden、type=hidden、无 href 的 a、非交互元素、测试 / 故事文件不报;
 * allow / components 选项生效。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { TEST_ID_RULES, easyUiPlugin } from "./index.mjs";
import { DEFAULT_COMPONENTS, requireDataTestId } from "./require-data-test-id.mjs";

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

const missing = { messageId: "missing" };
const domTestId = (name) => ({ messageId: "domTestId", data: { name } });
const nativeTestId = (name) => ({ messageId: "nativeTestId", data: { name } });

tester.run("easy-ui/require-data-test-id", requireDataTestId, {
  valid: [
    // data-test-id / testId 任一即可
    `const a = <button data-test-id="save">保存</button>;`,
    `const a = <Button testId="save">保存</Button>;`,
    `const a = <a href="/x" data-test-id="go">去</a>;`,
    `const a = <input data-test-id="q" />;`,
    // 展开属性:可能带了 id,放行
    `const a = <button {...props}>保存</button>;`,
    `const a = <Button {...rest} />;`,
    // 不是交互入口
    `const a = <button aria-hidden="true">x</button>;`,
    `const a = <button aria-hidden>x</button>;`,
    `const a = <input type="hidden" name="csrf" />;`,
    `const a = <input type={"hidden"} name="csrf" />;`,
    // a 没有 href 不算链接;非交互元素
    `const a = <a name="top">锚点</a>;`,
    `const a = <div className="card"><span>文字</span></div>;`,
    // role 不在名单
    `const a = <div role="dialog">x</div>;`,
    `const a = <div role="button" data-test-id="x" />;`,
    // 不在默认名单的组件
    `const a = <Card onClick={go} />;`,
    // 命名空间元素不当原生元素
    `const a = <svg:a />;`,
    // 同名但不是库的组件没有 testId 属性:data-test-id 才是对的(antd 的 Button、宿主自己的 Button、别处的命名空间)
    `import { Button } from "antd";\nconst a = <Button data-test-id="save">保存</Button>;`,
    `import { Button } from "antd";\nconst a = <Button href="/x" data-test-id="go">去</Button>;`,
    `import * as Antd from "antd";\nconst a = <Antd.Button data-test-id="save">保存</Antd.Button>;`,
    `import { Button } from "./components/button";\nconst a = <Button data-test-id="save">保存</Button>;`,
    `const Button = (p) => <button {...p} />;\nconst a = <Button data-test-id="save">保存</Button>;`,
    `const a = <Button data-test-id="save">保存</Button>;`,
    // 小写成员标签:有锚点 / 无 href 的 a / 非交互标签不报
    `const a = <motion.button data-test-id="x">x</motion.button>;`,
    `const a = <styled.a name="top">锚点</styled.a>;`,
    `const a = <motion.div className="card" />;`,
    `const a = <Ui.Card />;`,
    // 测试 / 故事文件默认放行
    { code: `const a = <button>x</button>;`, filename: "src/page.test.tsx" },
    { code: `const a = <button>x</button>;`, filename: "tests/page.spec.tsx" },
    { code: `const a = <button>x</button>;`, filename: "src/button.stories.tsx" },
    // allow 选项
    { code: `const a = <button>x</button>;`, filename: "app/legacy/page.tsx", options: [{ allow: ["app/legacy/**"] }] },
    // components 选项替换默认名单:Button 不再被盯
    { code: `const a = <Button>x</Button>;`, options: [{ components: ["Pill"] }] },
    { code: `const a = <Pill testId="p">x</Pill>;`, options: [{ components: ["Pill"] }] },
    // EasyUI 组件写 testId;宿主 Link 写 data-test-id
    `const a = <GuardedLink href="/x" testId="go">去</GuardedLink>;`,
    // 不在 components 名单里的宿主组件:data-test-id 照常放行
    `const a = <Chip role="button" data-test-id="c">x</Chip>;`,
    `const a = <Link href="/x" data-test-id="go">去</Link>;`,
    // RouterLink(库的站内链接):testId 或 data-test-id 都算
    `const a = <RouterLink href="/x" testId="go">去</RouterLink>;`,
    `import { RouterLink } from "@easy-enterprise/ui/router";\nconst a = <RouterLink href="/x" testId="go">去</RouterLink>;`,
    // 从库导入并改名为 Link:是库组件,testId 算数
    `import { RouterLink as Link } from "@easy-enterprise/ui/router";\nconst a = <Link href="/x" testId="go">去</Link>;`,
    // next/link 写 data-test-id 通过;next/link 不在交互名单之外的写法(命名导入)不受影响
    `import NextLink from "next/link";\nconst a = <NextLink href="/x" data-test-id="go">去</NextLink>;`,
    `import { Foo } from "next/link";\nconst a = <Foo href="/x" />;`,
    // domComponents 选项替换默认名单:Link 不再只认 data-test-id
    { code: `const a = <Link href="/x" testId="go">去</Link>;`, options: [{ domComponents: [] }] },
  ],
  invalid: [
    { code: `const a = <button>保存</button>;`, errors: [missing] },
    { code: `const a = <button type="submit" className="x">保存</button>;`, errors: [missing] },
    { code: `const a = <a href="/x">去</a>;`, errors: [missing] },
    { code: `const a = <input type="submit" value="提交" />;`, errors: [missing] },
    { code: `const a = <input type="button" value="点" />;`, errors: [missing] },
    { code: `const a = <input name="q" />;`, errors: [missing] },
    { code: `const a = <select name="s"><option>1</option></select>;`, errors: [missing] },
    { code: `const a = <textarea name="t" />;`, errors: [missing] },
    // aria-hidden 为 false / 动态时不豁免
    { code: `const a = <button aria-hidden="false">x</button>;`, errors: [missing] },
    { code: `const a = <button aria-hidden={hidden}>x</button>;`, errors: [missing] },
    // type 动态:按可交互处理
    { code: `const a = <input type={kind} />;`, errors: [missing] },
    // role
    ...["button", "link", "tab", "menuitem", "checkbox", "switch", "option"].map((role) => ({
      code: `const a = <div role="${role}">x</div>;`,
      errors: [missing],
    })),
    { code: `const a = <span role={"button"} onClick={go}>x</span>;`, errors: [missing] },
    // 默认组件名单(含命名空间写法)
    ...DEFAULT_COMPONENTS.map((name) => ({ code: `const a = <${name}>x</${name}>;`, errors: [missing] })),
    { code: `const a = <Ui.Button>x</Ui.Button>;`, errors: [missing] },
    // 小写成员标签按原生元素检查
    { code: `const a = <motion.button onClick={go}>x</motion.button>;`, errors: [missing] },
    { code: `const a = <motion.a href="/x">去</motion.a>;`, errors: [missing] },
    { code: `const a = <styled.button>x</styled.button>;`, errors: [missing] },
    { code: `const a = <Ui.input name="q" />;`, errors: [missing] },
    { code: `const a = <m.motion.div role="button" />;`, errors: [missing] },
    // 自闭合 + 嵌套各报一次
    {
      code: `const a = <form><button>a</button><Button testId="ok" /><Link href="/y" /></form>;`,
      errors: [missing, missing],
    },
    // 测试目录里的普通 tsx 不豁免;allow 只放行匹配的文件
    { code: `const a = <button>x</button>;`, filename: "tests/helpers/page.tsx", errors: [missing] },
    { code: `const a = <button>x</button>;`, filename: "app/page.tsx", options: [{ allow: ["app/legacy/**"] }], errors: [missing] },
    // components 选项替换默认名单:Pill 被盯,原生 button 仍被盯
    { code: `const a = <Pill>x</Pill>;`, options: [{ components: ["Pill"] }], errors: [missing] },
    { code: `const a = <button>x</button>;`, options: [{ components: [] }], errors: [missing] },
    // 原生元素与属性直落 DOM 的组件:testId 渲染不出锚点,不算
    { code: `const a = <button testId="save">保存</button>;`, errors: [missing] },
    { code: `const a = <a href="/x" testId="go">去</a>;`, errors: [missing] },
    { code: `const a = <Link href="/x" testId="go">去</Link>;`, errors: [domTestId("Link")] },
    { code: `const a = <NavLink href="/x" testId="go">去</NavLink>;`, options: [{ components: ["NavLink"], domComponents: ["NavLink"] }], errors: [domTestId("NavLink")] },
    // next/link:不论本地叫什么,testId 都被丢掉,指向 RouterLink
    { code: `import Link from "next/link";\nconst a = <Link href="/x" testId="go">去</Link>;`, errors: [domTestId("Link")] },
    { code: `import NextLink from "next/link";\nconst a = <NextLink href="/x" testId="go">去</NextLink>;`, errors: [domTestId("NextLink")] },
    { code: `import { default as AppLink } from "next/link";\nconst a = <AppLink href="/x" testId="go">去</AppLink>;`, errors: [domTestId("AppLink")] },
    // next/link 别名既没有 data-test-id 也没有 testId:照旧报缺失
    { code: `import NextLink from "next/link";\nconst a = <NextLink href="/x">去</NextLink>;`, errors: [missing] },
    // 库的 RouterLink 在默认名单里:缺 testId 报
    { code: `const a = <RouterLink href="/x">去</RouterLink>;`, errors: [missing] },
    { code: `import { RouterLink } from "@easy-enterprise/ui/router";\nconst a = <RouterLink href="/x">去</RouterLink>;`, errors: [missing] },
    // EasyUI 组件只认 testId:原生 data-test-id 报 nativeTestId(链接模式会丢)
    { code: `import { Button } from "@easy-enterprise/ui";\nconst a = <Button data-test-id="save">保存</Button>;`, errors: [nativeTestId("Button")] },
    { code: `import { Button } from "@easy-enterprise/ui";\nconst a = <Button href="/x" data-test-id="go">去</Button>;`, errors: [nativeTestId("Button")] },
    { code: `import { GuardedButton } from "@easy-enterprise/ui/primitives";\nconst a = <GuardedButton data-test-id="del">删除</GuardedButton>;`, errors: [nativeTestId("GuardedButton")] },
    { code: `import * as Ui from "@easy-enterprise/ui";\nconst a = <Ui.Button data-test-id="save">保存</Ui.Button>;`, errors: [nativeTestId("Button")] },
    // 库的按钮没有锚点时照旧报缺失
    { code: `import { Button } from "@easy-enterprise/ui";\nconst a = <Button>保存</Button>;`, errors: [missing] },
    { code: `import { RouterLink as Link } from "@easy-enterprise/ui/router";\nconst a = <Link href="/x" data-test-id="go">去</Link>;`, errors: [nativeTestId("Link")] },
  ],
});

tsTester.run("easy-ui/require-data-test-id (typescript parser)", requireDataTestId, {
  valid: [
    {
      code: `export const A = (p: Props) => <button data-test-id="x" onClick={() => p.go()}>x</button>;`,
      filename: "app/a.tsx",
    },
  ],
  invalid: [
    {
      code: `export const A = (p: Props) => <button onClick={() => p.go()}>x</button>;`,
      filename: "app/a.tsx",
      errors: [missing],
    },
  ],
});

describe("插件注册", () => {
  it("TEST_ID_RULES 里的规则都已在插件中注册", () => {
    expect(TEST_ID_RULES).toEqual(["easy-ui/require-data-test-id"]);
    for (const rule of TEST_ID_RULES) {
      expect(easyUiPlugin.rules[rule.replace("easy-ui/", "")]).toBe(requireDataTestId);
    }
  });
});
