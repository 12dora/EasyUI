// @vitest-environment happy-dom
/**
 * 用户风险:明细表格的产品列里选了长名字(「客户型号（型号 · 公司）」),单选框里的已选值折成两行,
 * 选择框与整行被撑高;多选 / 自定义输入被一刀切钉死高度、搜索框被截断。
 * happy-dom 不排版也不算层叠:这里钉住 theme.css 里的规则文本(选择器、所在层、用 antd 自己的尺寸变量),
 * 再渲染真实 antd Select,确认规则选中的正是单选已选值所在的节点、全文留在 title 上。
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldSelect } from "./field-adapter-select";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const theme = readFileSync(resolve(import.meta.dirname, "../theme.css"), "utf8");

const SINGLE = ".ant-select-single:not(.ant-select-customize)";
const LONG = { value: "p1", label: "标准件（M-100 · 华东精工制造有限公司第二分厂）" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

/** 去掉注释、空白归一后的样式表文本(不受格式化工具改排版影响)。 */
const css = theme.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");

/** 选择器列表里含 `selector` 的规则块:返回 { 选择器列表, 正文, 起点 }。 */
function ruleOf(selector: string): { selectors: string[]; body: string; at: number } {
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(",").map((part) => part.trim());
    if (selectors.includes(selector)) return { selectors, body: match[2], at: match.index ?? 0 };
  }
  throw new Error(`theme.css 中找不到 ${selector}`);
}

/** 声明 `prop: value` 在正文里(空白不敏感)。 */
function declares(body: string, prop: string, value: string): boolean {
  return body.split(";").some((decl) => decl.replace(/\s+/g, "") === `${prop}:${value}`.replace(/\s+/g, ""));
}

describe("单选 Select 一行高 —— theme.css 规则", () => {
  it("根节点钉在 antd 尺寸变量上(sm / md / lg 随 size 切换),不写死像素", () => {
    expect(declares(ruleOf(SINGLE).body, "height", "var(--ant-select-height)")).toBe(true);
  });

  it("已选值层单行截断", () => {
    const { body } = ruleOf(`${SINGLE} .ant-select-content-value`);
    for (const [prop, value] of [["white-space", "nowrap"], ["overflow", "hidden"], ["text-overflow", "ellipsis"], ["min-width", "0"]]) {
      expect(declares(body, prop, value), prop).toBe(true);
    }
  });

  it("在 components 层(压过 @layer antd),不给多选钉高", () => {
    const before = css.slice(0, ruleOf(SINGLE).at);
    const layerAt = before.lastIndexOf("@layer components {");
    expect(layerAt).toBeGreaterThan(-1);
    // 与 @layer 之间没有闭合的顶层块:规则就在这一层里。
    expect(before.slice(layerAt).includes("}")).toBe(false);
    expect(css).not.toMatch(/\.ant-select-multiple[^{]*\{[^}]*height:\s*var\(--ant-select-height\)/);
  });
});

describe("单选 Select 一行高 —— 规则命中的节点", () => {
  it("已选长名字:根节点是单选、非自定义输入;内容层带有值类与全文 title", async () => {
    view = await mount(<FieldSelect options={[LONG]} value={LONG.value} />);
    const root = view.host.querySelector<HTMLElement>(".ant-select") as HTMLElement;
    expect(root.classList.contains("ant-select-single")).toBe(true);
    expect(root.classList.contains("ant-select-customize")).toBe(false);
    const content = root.querySelector<HTMLElement>(".ant-select-content") as HTMLElement;
    expect(content.classList.contains("ant-select-content-has-value")).toBe(true);
    expect(content.textContent).toContain(LONG.label);
    // 截断后的全文:rc-select 把已选值的文字写到内容层(或带选项样式时的已选值层)的 title 上。
    const titled = root.querySelector<HTMLElement>(".ant-select-content[title], .ant-select-content-value[title]");
    expect(titled?.getAttribute("title")).toBe(LONG.label);
  });

  it("多选不走单选规则", async () => {
    view = await mount(<FieldSelect mode="multiple" options={[LONG]} value={[LONG.value]} />);
    const root = view.host.querySelector<HTMLElement>(".ant-select") as HTMLElement;
    expect(root.classList.contains("ant-select-single")).toBe(false);
  });
});
