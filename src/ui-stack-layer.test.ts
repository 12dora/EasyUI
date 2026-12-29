import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// .ui-stack 行距的契约:在 components 层、:where() 零特异性、可用 data-stack-exempt 豁免。
// 层叠结果 happy-dom 算不出来,只能按 CSS 文本锁住(同 theme-layers.test.ts)。
const theme = readFileSync(resolve(import.meta.dirname, "theme.css"), "utf8");
const STACKS = [".ui-stack", ".ui-stack-sm", ".ui-stack-md", ".ui-stack-lg"];

function depthBetween(from: number, to: number): number {
  const text = theme.slice(from, to);
  return text.split("{").length - text.split("}").length;
}

describe(".ui-stack 行距", () => {
  it.each(STACKS)("%s 的规则整体包在 :where() 里并排除 data-stack-exempt", (stack) => {
    const marker = `:where(${stack} > * + *:not([data-stack-exempt]))`;
    expect(theme, `theme.css 中找不到 ${marker}`).toContain(marker);
  });

  it.each(STACKS)("%s 的规则在 @layer components 里,工具类(mt-*)不用 ! 就能覆盖", (stack) => {
    const at = theme.indexOf(`:where(${stack} > * + *`);
    const layerStart = theme.lastIndexOf("@layer components", at);
    expect(layerStart).toBeGreaterThan(-1);
    // 从层的 `{` 之后到规则起点仍在该层块内(深度恰好为 1)。
    expect(depthBetween(layerStart, at)).toBe(1);
  });

  it(".ui-stack-md 与 .ui-stack 同一档(16px 回退,读 --ui-gap-md)", () => {
    const rule = (stack: string) => theme.match(new RegExp(`:where\\(${stack.replace(".", "\\.")} > \\* \\+ \\*:not\\(\\[data-stack-exempt\\]\\)\\) \\{([^}]*)\\}`))?.[1]?.trim();
    expect(rule(".ui-stack-md")).toBeDefined();
    expect(rule(".ui-stack-md")).toBe(rule(".ui-stack"));
  });

  it("不再留无层的 .ui-stack 行距规则(它会无条件压过子元素的 mt-*)", () => {
    const unlayered = theme.split("\n").filter((line) => /^\.ui-stack(?:-sm|-md|-lg)?\s*>/.test(line));
    expect(unlayered).toEqual([]);
  });
});

// 字段后紧跟内容的间距(0.87):theme.css 里 `form > 字段 + 内容` 的 margin-top。同样只能按 CSS 文本锁住。
describe("字段后紧跟内容的间距", () => {
  const at = theme.indexOf('form:not(.ant-form-inline) > :is([data-part="field"]');
  const start = theme.lastIndexOf(":where(", at);
  const end = theme.indexOf("margin-top: var(--ui-gap-lg, 8px);", at);
  const rule = theme.slice(start, end);

  it("在 @layer components 里、:where() 零特异性、取 --ui-gap-lg", () => {
    expect(at).toBeGreaterThan(-1);
    expect(depthBetween(theme.lastIndexOf("@layer components", at), start)).toBe(1);
    expect(end).toBeGreaterThan(at);
  });

  it("只作用于非横排表单的直接子级,排除字段 / 栅格 / 分区 / 页脚 / 隐藏节点 / data-stack-exempt", () => {
    expect(rule).toContain("form:not(.ant-form-inline) > ");
    for (const excluded of ['[data-part="field"]', '[data-part="form-grid"]', '[data-part="form-section"]', '[data-part="form-footer"]', '[data-part$="-footer"]', "footer", "[hidden]", 'input[type="hidden"]', "[data-stack-exempt]"]) {
      expect(rule, excluded).toContain(excluded);
    }
  });

  it("字段与内容之间隔着 0 / 1 / 2 个隐藏节点时都生效(隐藏节点会断开相邻兄弟选择器)", () => {
    const bridge = ':is([hidden], .ant-form-item-hidden, input[type="hidden"])';
    const variants = rule.split(/\)\s*,\s*form:not\(/).length;
    expect(variants).toBe(3);
    expect(rule).toContain(`${bridge} + :not(`);
    expect(rule).toContain(`${bridge} + ${bridge} + :not(`);
  });
});
