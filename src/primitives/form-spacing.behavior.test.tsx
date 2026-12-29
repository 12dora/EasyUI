// @vitest-environment happy-dom
/**
 * 用户风险:表单行距不是一把刻度 —— FormSection 里直接放 Field 时字段贴在一起(card 正文没有栈)
 * 或只有 8px(plain 用的是 gap-sm),而 FormGrid 里是 12px;Section 标题下写死 16px 不随「行距」偏好动;
 * 缺省档的令牌偏离设计刻度(标签→控件 8px、字段行距 16px、区块间 24px)。
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FormSection } from "./form-grid";
import { Section } from "./section";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const THEME = readFileSync(resolve(import.meta.dirname, "../theme.css"), "utf8");

/** 某个选择器块里的 `--name: Npx`。 */
function tokenPx(selector: string, name: string): number {
  const start = THEME.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  const block = THEME.slice(start, THEME.indexOf("}", start));
  const match = new RegExp(`${name}:\\s*(\\d+)px`).exec(block);
  expect(match).not.toBeNull();
  return Number(match?.[1]);
}

describe("纵向节奏令牌(缺省紧凑档:标签→控件 4、字段行距 4)", () => {
  it.each([":root", ':root[data-ui-density="compact"]'])("%s:字段间 4、标签→控件 4、卡片列缝 8、区块间 12", (selector) => {
    expect(tokenPx(selector, "--ui-gap-md")).toBe(4);
    expect(tokenPx(selector, "--ui-field-gap")).toBe(4);
    expect(tokenPx(selector, "--ui-gap-lg")).toBe(8);
    expect(tokenPx(selector, "--ui-section-gap")).toBe(12);
  });

  it("适中档:字段间 8、标签→控件 4、卡片列缝 12、区块间 16", () => {
    const selector = ':root[data-ui-density="cozy"]';
    expect(tokenPx(selector, "--ui-gap-md")).toBe(8);
    expect(tokenPx(selector, "--ui-field-gap")).toBe(4);
    expect(tokenPx(selector, "--ui-gap-lg")).toBe(12);
    expect(tokenPx(selector, "--ui-section-gap")).toBe(16);
  });

  it("宽松档 = 0.34 的紧凑值:字段间 16、标签→控件 8、卡片列缝 16、区块间 24", () => {
    const selector = ':root[data-ui-density="comfortable"]';
    expect(tokenPx(selector, "--ui-gap-md")).toBe(16);
    expect(tokenPx(selector, "--ui-field-gap")).toBe(8);
    expect(tokenPx(selector, "--ui-gap-lg")).toBe(16);
    expect(tokenPx(selector, "--ui-section-gap")).toBe(24);
  });

  it("档位逐级不收紧:紧凑 ≤ 适中 ≤ 宽松", () => {
    for (const name of ["--ui-gap-sm", "--ui-gap-md", "--ui-gap-lg", "--ui-field-gap", "--ui-section-gap", "--ui-card-pad", "--ui-list-row-py", "--ui-page-header-pb", "--ui-shell-pb", "--ui-dialog-px"]) {
      const [compact, cozy, comfortable] = ["compact", "cozy", "comfortable"].map((step) => tokenPx(`:root[data-ui-density="${step}"]`, name));
      expect(cozy, name).toBeGreaterThanOrEqual(compact);
      expect(comfortable, name).toBeGreaterThanOrEqual(cozy);
    }
  });
});

describe("FormSection 正文节奏", () => {
  it("plain:Field 直接放进来,正文是表单列栅格(行距 = --form-gap = FormGrid 同档)", async () => {
    view = await mount(
      <FormSection title="基本信息" testId="plain">
        <Field label="名称"><Input /></Field>
        <Field label="编码"><Input /></Field>
      </FormSection>,
    );
    const grid = byTestId(view.host, "plain").querySelector("[data-part='form-section-grid']") as HTMLElement;
    const body = grid.querySelector("[data-part='form-section-grid-body']") as HTMLElement;

    expect(grid.style.getPropertyValue("--form-gap")).toBe("var(--ui-gap-md,4px)");
    expect(body.className.split(/\s+/)).toContain("gap-[var(--form-gap)]");
    expect(body.querySelectorAll(":scope > [data-part='field']")).toHaveLength(2);
  });

  it("card:CardBody 里是同一套栅格", async () => {
    view = await mount(
      <FormSection surface="card" title="基本信息" testId="card">
        <Field label="名称"><Input /></Field>
      </FormSection>,
    );
    const body = byTestId(view.host, "card").querySelector("[data-part='card-body']") as HTMLElement;

    expect(body.querySelector("[data-part='form-section-grid'][data-form-grid]")).not.toBeNull();
  });
});

describe("Section 标题 / 说明下的间距走刻度", () => {
  it("标题带(说明在带内、发丝线之上)的下外边距是 --ui-gap-md,不再写死 mb-4", async () => {
    view = await mount(
      <Section title="基本信息" description="对外展示" testId="s">
        <p>内容</p>
      </Section>,
    );
    const root = byTestId(view.host, "s");
    const header = root.querySelector("header") as HTMLElement;
    const description = header.querySelector("[data-part='section-description']") as HTMLElement;

    expect(header.className.split(/\s+/)).toContain("mb-[var(--ui-gap-md,16px)]");
    expect(header.className.split(/\s+/)).not.toContain("mb-4");
    // 说明与标题行同属一个标题带(BlockHeader),不再单独带外边距。
    expect(description.className.split(/\s+/)).not.toContain("mb-4");
    expect(description.className).not.toMatch(/(^|\s)mb-/);
  });
});
