// @vitest-environment happy-dom
/**
 * 用户风险(0.51.1):详情里点「修改」弹出的输入框和下面的「取消 / 保存」贴在一起(宿主忘了 `ui-stack`,或用 `mt-0` 盖掉了库留的分组间距),巡检照样绿;
 * 或者反过来,对页脚里的动作行、横排表单里与字段并排的按钮误报。
 * 几何夹具同 `testing-playwright.forms.behavior.test.ts`(假布局见 forms-test-support.ts):`data-rect="左,上,宽,高"`、`data-style` 喂样式与变量。
 */
import { describe, expect, it } from "vitest";

import { auditFieldActionGapsInPage } from "./index.mjs";
import { mount, rules, runSerialized, useFakeLayout } from "./forms-test-support";

useFakeLayout();

/** 走与 Playwright 相同的序列化路径(只用函数源码重建),页内函数引用模块作用域会直接 ReferenceError。 */
const audit = () => runSerialized(auditFieldActionGapsInPage) as ReturnType<typeof auditFieldActionGapsInPage>;

/** 一个 32px 高的字段(顶边 0)与它下面的动作行;`gap` = 两者间距,`token` = 动作行读到的 `--ui-gap-lg`(空串 = 读不到)。 */
const field = (part = "field") => `<div data-part="${part}" data-rect="0,0,320,32"></div>`;
const row = (gap: number, token = "16px", attrs = "") =>
  `<div data-part="action-row" ${attrs} ${token ? `data-style='{"--ui-gap-lg":"${token}"}'` : ""} data-rect="0,${32 + gap},320,32"><button data-rect="260,${32 + gap},60,32">保存</button></div>`;
const form = (body: string) => `<form data-rect="0,0,320,200">${body}</form>`;

describe("field-action-gap", () => {
  it("flags an action row flush against the field above it and reports the missing distance", () => {
    mount(form(field() + row(0)));
    const violations = audit();
    expect(rules(violations)).toEqual(["field-action-gap"]);
    expect(violations[0]?.delta).toBe(16);
    expect(violations[0]?.detail).toContain("needs ≥ 16.0px");
  });

  it("passes when the gap equals the action-row rhythm (--ui-gap-lg), at every density (token read at runtime)", () => {
    mount(form(field() + row(16)));
    expect(audit()).toEqual([]);
    // 紧凑档:分组间距 8px。8px 合规;被盖回字段行距 4px(--ui-gap-md)要报,0 也报。
    mount(form(field() + row(8, "8px")));
    expect(audit()).toEqual([]);
    mount(form(field() + row(4, "8px")));
    expect(audit()[0]?.delta).toBe(4);
    mount(form(field() + row(0, "8px")));
    expect(rules(audit())).toEqual(["field-action-gap"]);
    // 适中档 12px:8px(字段行距)不够。
    mount(form(field() + row(8, "12px")));
    expect(audit()[0]?.delta).toBe(4);
    // rem 写法同样读得出(根字号 16px)。
    mount(form(field() + row(8, "1rem")));
    expect(audit()[0]?.delta).toBe(8);
  });

  it("falls back to 8px when the token is not readable", () => {
    mount(form(field() + row(4, "")));
    const violations = audit();
    expect(rules(violations)).toEqual(["field-action-gap"]);
    expect(violations[0]?.delta).toBe(4);
    mount(form(field() + row(8, "")));
    expect(audit()).toEqual([]);
  });

  it("also measures an action row right below a form grid or form section", () => {
    mount(form(field("form-grid") + row(0)));
    expect(rules(audit())).toEqual(["field-action-gap"]);
    mount(form(field("form-section") + row(2)));
    expect(audit()[0]?.delta).toBe(14);
  });

  it("flags a same-column overlap (negative gap) instead of mistaking it for a side-by-side row", () => {
    // 字段 (0,0,320,32),动作行 (0,28,320,32):纵向重叠 4px、横向完全相交。
    mount(form(field() + row(-4)));
    const violations = audit();
    expect(rules(violations)).toEqual(["field-action-gap"]);
    expect(violations[0]?.delta).toBe(20);
    expect(violations[0]?.detail).toContain("overlaps the field above it by 4.0px");
    // 横向只相交一部分(右对齐的窄动作行)也是同一列。
    mount(form(field() + `<div data-part="action-row" data-style='{"--ui-gap-lg":"16px"}' data-rect="200,20,120,32"></div>`));
    expect(audit()[0]?.delta).toBe(28);
    // 真正并排:横向不相交,纵向区间重叠也不报;贴着右缘(left = right)同样算并排。
    mount(form(field() + `<div data-part="action-row" data-style='{"--ui-gap-lg":"16px"}' data-rect="320,4,120,32"></div>`));
    expect(audit()).toEqual([]);
  });

  it("skips hidden and out-of-flow siblings between the field and the action row", () => {
    const hidden = `<span data-rect="0,0,0,0"></span>`;
    const floating = `<div data-style='{"position":"absolute"}' data-rect="0,0,20,20"></div>`;
    mount(form(field() + hidden + floating + row(0)));
    expect(rules(audit())).toEqual(["field-action-gap"]);
  });

  it("does not measure footers, rows beside the field, or rows that do not follow a field", () => {
    // 表单页脚 / 抽屉页脚 / 对话框页脚(测试 id 以 -footer 结尾)里的动作行:页脚自带留白。
    mount(form(field() + `<div data-part="form-footer" data-rect="0,32,320,48">${row(0)}</div>`));
    expect(audit()).toEqual([]);
    mount(form(field()) + `<div data-test-id="edit-dialog-footer" data-rect="0,32,320,48">${field() + row(0)}</div>`);
    expect(audit()).toEqual([]);
    // 横排表单:动作行在字段右侧,顶边不低于字段底边。
    mount(form(field() + `<div data-part="action-row" data-style='{"--ui-gap-lg":"16px"}' data-rect="330,0,120,32"></div>`));
    expect(audit()).toEqual([]);
    // 上一个兄弟不是字段(提示条 / 普通块):不归这条规则。
    mount(form(field() + `<p data-rect="0,32,320,20">说明</p>` + `<div data-part="action-row" data-rect="0,52,320,32"></div>`));
    expect(audit()).toEqual([]);
    // 看不见的动作行不量。
    mount(form(field() + `<div data-part="action-row" data-rect="0,32,0,0"></div>`));
    expect(audit()).toEqual([]);
  });

  it("honours data-align-ignore", () => {
    mount(form(field() + row(0, "16px", 'data-align-ignore="field-action-gap"')));
    expect(audit()).toEqual([]);
  });
});

describe("hand-rolled button rows after a field (0.87)", () => {
  /** 手写按钮行(没有 data-part="action-row"):量法与动作行相同。 */
  const hand = (gap: number, inner = "<button>保存</button>", attrs = "") =>
    `<div ${attrs} data-style='{"--ui-gap-lg":"8px"}' data-rect="0,${32 + gap},320,24">${inner}</div>`;

  it("flags a hand-rolled button row flush against the field and reports the missing distance", () => {
    mount(form(field() + hand(0)));
    const violations = audit();
    expect(rules(violations)).toEqual(["field-action-gap"]);
    expect(violations[0]?.delta).toBe(8);
    expect(violations[0]?.detail).toContain("button row sits 0.0px below the field above it");
  });

  it("passes at --ui-gap-lg, and flags a same-column overlap (error line sitting on the row)", () => {
    mount(form(field() + hand(8)));
    expect(audit()).toEqual([]);
    mount(form(field() + hand(-4)));
    expect(audit()[0]?.detail).toContain("overlaps the field above it by 4.0px");
  });

  it("measures link / role=button / data-part=button rows and nested buttons; ignores plain text and plain controls", () => {
    for (const inner of [`<a href="/x">更多</a>`, `<span role="button">更多</span>`, `<span data-part="button">更多</span>`, `<div><span><button>深层</button></span></div>`]) {
      mount(form(field() + hand(0, inner)));
      expect(rules(audit())).toEqual(["field-action-gap"]);
    }
    for (const inner of [
      "<span>只是一行说明</span>",
      `<label><input type="checkbox" />记住</label>`,
      `<span data-part="switch"><button role="switch" aria-checked="false">启用</button></span>`,
      `<button role="checkbox" aria-checked="false">记住</button>`,
      "<input />",
      "<select></select>",
      "<textarea></textarea>",
    ]) {
      mount(form(field() + hand(0, inner)));
      expect(audit()).toEqual([]);
    }
  });

  it("measures a bare button that is itself the next sibling", () => {
    mount(form(field() + `<button data-style='{"--ui-gap-lg":"8px"}' data-rect="0,32,60,24">保存</button>`));
    expect(rules(audit())).toEqual(["field-action-gap"]);
  });

  it("skips siblings that wrap another field / grid / section (they follow field spacing, not action-row spacing)", () => {
    for (const part of ["field", "form-grid", "form-section"]) {
      mount(form(field() + hand(0, `<div data-part="${part}" data-rect="0,32,320,24"></div><button>保存</button>`)));
      expect(audit()).toEqual([]);
    }
  });

  it("inside a grid body only measures action rows and button-only rows", () => {
    const inGrid = (below: string) => `<form data-rect="0,0,320,200"><div data-part="form-layout-body" data-rect="0,0,320,200">${field()}${below}</div></form>`;
    mount(inGrid(hand(0, `<input /><button>设置</button>`)));
    expect(audit()).toEqual([]);
    mount(inGrid(hand(0)));
    expect(rules(audit())).toEqual(["field-action-gap"]);
    mount(inGrid(row(0)));
    expect(rules(audit())).toEqual(["field-action-gap"]);
  });

  it("does not measure field to field, footers, rows beside the field, or the opt-out", () => {
    mount(form(field() + field()));
    expect(audit()).toEqual([]);
    mount(form(field() + `<div data-part="form-footer" data-rect="0,32,320,24"><button>保存</button></div>`));
    expect(audit()).toEqual([]);
    mount(form(field() + `<div data-style='{"--ui-gap-lg":"8px"}' data-rect="330,0,120,24"><button>保存</button></div>`));
    expect(audit()).toEqual([]);
    mount(form(field() + hand(0, "<button>保存</button>", 'data-align-ignore="field-action-gap"')));
    expect(audit()).toEqual([]);
  });
});
