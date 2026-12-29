// @vitest-environment happy-dom
/**
 * 用户风险:回车没检索 / 输入法上屏的回车误检索、选字段建议时误提交、着色与文字错位、错误提示读屏读不到、
 * 重置后草稿还在、单行粘贴进换行、展开收起丢内容、检索 / 重置 / 附加按钮对不齐。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { ControlSizeProvider } from "../control-size";
import { click, fill, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Button } from "../primitives/button";
import { QueryInput, type QueryInputProps } from "./query-input";
import type { QueryField, QueryToken } from "./query-input-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const q = (id: string) => document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
const input = () => q("query-input") as HTMLTextAreaElement;

const FIELDS: QueryField[] = [
  { key: "TTL", label: "标题", aliases: ["title"] },
  { key: "TAC", label: "标题摘要权利要求" },
  { key: "AN", label: "申请人" },
];

/** 测试用切分:字段前缀、AND / OR / NOT、括号、引号短语。 */
function tokenize(text: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  for (const match of text.matchAll(/[A-Za-z一-鿿]+[:：]|\b(?:AND|OR|NOT)\b|"[^"]*"?|[()]/g)) {
    const value = match[0];
    const kind = value.startsWith('"') ? "phrase" : /[:：]$/.test(value) ? "field" : /[()]/.test(value) ? "paren" : "operator";
    tokens.push({ start: match.index, end: match.index + value.length, kind });
  }
  return tokens;
}

function props(overrides: Partial<QueryInputProps> = {}): QueryInputProps {
  return { onSubmit: vi.fn(), testId: "query", ...overrides };
}

async function key(name: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    input().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init }));
  });
}

async function focusInput() {
  await act(async () => input().focus());
}

describe("QueryInput 提交与重置", () => {
  it("default copy: placeholder, accessible name, 检索 / 重置", async () => {
    view = await mount(<QueryInput {...props()} />);
    expect(input().placeholder).toBe("输入关键词或检索式");
    expect(input().getAttribute("aria-label")).toBe("检索式");
    expect(q("query-submit")!.textContent).toBe("检索");
    expect(q("query-reset")!.textContent).toBe("重置");
  });

  it("Enter submits the raw draft; the 检索 button does the same", async () => {
    const onSubmit = vi.fn();
    view = await mount(<QueryInput {...props({ onSubmit })} />);
    await fill(input(), " TTL:热管散热器 ");
    await key("Enter");
    expect(onSubmit).toHaveBeenLastCalledWith(" TTL:热管散热器 ");
    await click(q("query-submit")!);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("Enter while an IME is composing does not submit", async () => {
    const onSubmit = vi.fn();
    view = await mount(<QueryInput {...props({ onSubmit })} />);
    await fill(input(), "散热器");
    await key("Enter", { isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("重置 clears the draft, calls onReset and keeps focus in the box", async () => {
    const onReset = vi.fn();
    const onChange = vi.fn();
    view = await mount(<QueryInput {...props({ onReset, onChange, defaultValue: "AN:示例企业" })} />);
    await click(q("query-reset")!);
    expect(input().value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input());
  });

  it("controlled value follows the host", async () => {
    function Host() {
      const [value, setValue] = useState("散热器");
      return <QueryInput {...props()} value={value} onChange={(next) => setValue(next.toUpperCase())} />;
    }
    view = await mount(<Host />);
    expect(input().value).toBe("散热器");
    await fill(input(), "ttl:x");
    expect(input().value).toBe("TTL:X");
  });

  it("Enter while busy (a search in flight) does not submit again", async () => {
    const onSubmit = vi.fn();
    view = await mount(<QueryInput {...props({ onSubmit, busy: true, defaultValue: "TTL:散热器" })} />);
    await key("Enter");
    await click(q("query-submit")!);
    expect(onSubmit).not.toHaveBeenCalled();
    await view.rerender(<QueryInput {...props({ onSubmit, busy: false, defaultValue: "TTL:散热器" })} />);
    await key("Enter");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("busy marks 检索 as busy; disabled disables everything", async () => {
    view = await mount(<QueryInput {...props({ busy: true })} />);
    expect(q("query-submit")!.getAttribute("aria-busy")).toBe("true");
    await view.rerender(<QueryInput {...props({ disabled: true })} />);
    expect(input().disabled).toBe(true);
    expect((q("query-reset") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("QueryInput 着色与错误", () => {
  it("the overlay mirrors the text with token kinds and is hidden from screen readers", async () => {
    view = await mount(<QueryInput {...props({ tokenize, defaultValue: 'TTL:散热器 AND "均热板"' })} />);
    const overlay = q("query-overlay")!;
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlay.textContent).toBe('TTL:散热器 AND "均热板"​');
    const kinds = [...overlay.querySelectorAll("[data-kind]")].map((node) => [node.textContent, node.getAttribute("data-kind")]);
    expect(kinds).toEqual([["TTL:", "field"], ["AND", "operator"], ['"均热板"', "phrase"]]);
  });

  it("an error shows its message as an alert, links it to the box and marks the range", async () => {
    view = await mount(<QueryInput {...props({ defaultValue: "TTL:(散热器", error: { message: "括号未闭合：在末尾补上「)」。", range: { start: 4, end: 5 } } })} />);
    const error = q("query-error")!;
    expect(error.getAttribute("role")).toBe("alert");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(input().getAttribute("aria-describedby")).toBe(error.id);
    expect(q("query-overlay")!.querySelector("[data-error]")!.textContent).toBe("(");
  });
});

describe("QueryInput 输入框与覆盖层同一套排版", () => {
  // theme.css 无层的原生字段重置 `font: inherit; color: inherit` 压过 textarea 上的工具类:字号 / 行高 / 颜色类写在
  // textarea 或覆盖层自身上,两层就会各用各的字号而重影(0.31 首版的视觉回归)。真实计算样式的逐项比对在
  // gallery/tests/query-input-alignment.spec.ts;这里守住结构:排版只在共同父盒上,文字透明走内联样式。
  const TYPE_CLASS = /(^|\s)(text-(?!ink\b|amber\b)[a-z0-9[\]-]+|leading-[^\s]+|font-[^\s]+|tracking-[^\s]+)/;

  it.each([false, true])("expanded=%s: typography lives on the shared parent only; text is transparent inline; wrap rules match", async (expanded) => {
    view = await mount(<QueryInput {...props({ tokenize, defaultExpanded: expanded, defaultValue: "TTL:散热器 AND 均热板" })} />);
    const overlay = q("query-overlay")!;
    const textarea = input();
    const shared = textarea.parentElement!;
    expect(overlay.parentElement).toBe(shared);
    expect(shared.getAttribute("data-part")).toBe("query-input-text");
    expect(shared.className).toMatch(/(^|\s)text-body(\s|$)/);
    expect(shared.className).toMatch(/(^|\s)leading-5(\s|$)/);
    expect(textarea.className).not.toMatch(TYPE_CLASS);
    expect(overlay.className.replace(/(^|\s)text-ink(\s|$)/, " ")).not.toMatch(TYPE_CLASS);
    expect(textarea.style.color).toBe("transparent");
    expect(textarea.className).toContain("caret-ink");
    expect(textarea.className).toContain("placeholder:text-ink-faint");
    for (const prop of ["whiteSpace", "overflowWrap", "scrollbarGutter"] as const) expect(overlay.style[prop]).toBe(textarea.style[prop]);
    const padding = (el: HTMLElement) => el.className.split(/\s+/).filter((c) => /^p[xytrbl]?-/.test(c)).sort();
    expect(padding(overlay)).toEqual(padding(textarea));
  });
});

describe("QueryInput 字段建议", () => {
  it("typing a prefix opens a listbox; ↓ moves the highlight; Enter picks instead of submitting", async () => {
    const onSubmit = vi.fn();
    view = await mount(<QueryInput {...props({ onSubmit, fields: FIELDS })} />);
    await focusInput();
    await fill(input(), "散热器 AND 标");
    const list = q("query-suggestions")!;
    expect(list.getAttribute("role")).toBe("listbox");
    // textarea 保留原生 textbox 角色(ARIA in HTML 不允许 role="combobox"),用弹层属性接上列表。
    expect(input().hasAttribute("role")).toBe(false);
    expect(input().getAttribute("aria-haspopup")).toBe("listbox");
    expect(input().getAttribute("aria-autocomplete")).toBe("list");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    expect(input().getAttribute("aria-controls")).toBe(list.id);
    expect(input().getAttribute("aria-activedescendant")).toBe(list.querySelector("[role='option']")!.id);
    const options = [...list.querySelectorAll("[role='option']")];
    expect(options.map((option) => option.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    // 悬停底色走 token 过渡(时长随 MotionPolicy 缩放)。
    expect(options[0]!.className).toContain("transition-colors");
    expect(options[0]!.className).toContain("duration-[var(--duration-fast)]");
    await key("ArrowDown");
    expect(input().getAttribute("aria-activedescendant")).toBe(options[1]!.id);
    await key("ArrowUp");
    await key("Enter");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input().value).toBe("散热器 AND 标题:");
    expect(q("query-suggestions")).toBeNull();
  });

  it("Tab does not pick unless the user arrowed to an item; after ↓ / ↑ it picks", async () => {
    view = await mount(<QueryInput {...props({ fields: FIELDS })} />);
    await focusInput();
    await fill(input(), "标");
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => {
      input().dispatchEvent(tab);
    });
    expect(tab.defaultPrevented).toBe(false);
    expect(input().value).toBe("标");
    await key("ArrowDown");
    await key("Tab");
    expect(input().value).toBe("标题摘要权利要求:");
  });

  it("a latin prefix inserts the field code; clicking an option picks it", async () => {
    view = await mount(<QueryInput {...props({ fields: FIELDS })} />);
    await focusInput();
    await fill(input(), "ti");
    await click(q("query-suggestions-TTL")!);
    expect(input().value).toBe("TTL:");
  });

  it("Esc closes the suggestions until the text changes", async () => {
    view = await mount(<QueryInput {...props({ fields: FIELDS })} />);
    await focusInput();
    await fill(input(), "申");
    expect(q("query-suggestions")).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(q("query-suggestions")).toBeNull();
    await fill(input(), "申请");
    expect(q("query-suggestions")).not.toBeNull();
  });
});

describe("QueryInput 单行 / 多行与语法说明", () => {
  it("single line folds pasted newlines; expanding keeps them; collapsing folds them back", async () => {
    view = await mount(<QueryInput {...props()} />);
    await fill(input(), "散热器\n均热板");
    expect(input().value).toBe("散热器 均热板");
    const expand = q("query-expand")!;
    expect(expand.getAttribute("aria-label")).toBe("展开输入框");
    await click(expand);
    expect(input().getAttribute("rows")).toBe("4");
    expect(q("query-expand")!.getAttribute("aria-expanded")).toBe("true");
    await fill(input(), "散热器\nAND 均热板");
    expect(input().value).toBe("散热器\nAND 均热板");
    await key("Enter", { shiftKey: true });
    await click(q("query-expand")!);
    expect(input().getAttribute("rows")).toBe("1");
    expect(input().value).toBe("散热器 AND 均热板");
  });

  it("a controlled value with a newline while collapsed auto-expands instead of flattening the host's value", async () => {
    const onChange = vi.fn();
    view = await mount(<QueryInput {...props({ value: "散热器", onChange })} />);
    expect(input().getAttribute("rows")).toBe("1");
    await view.rerender(<QueryInput {...props({ value: "散热器\nAND 均热板", onChange })} />);
    expect(input().getAttribute("rows")).toBe("4");
    expect(input().value).toBe("散热器\nAND 均热板");
    expect(q("query-expand")!.getAttribute("aria-expanded")).toBe("true");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Shift+Enter inserts a line in multi-line mode instead of submitting", async () => {
    const onSubmit = vi.fn();
    view = await mount(<QueryInput {...props({ onSubmit, defaultExpanded: true })} />);
    await key("Enter", { shiftKey: true });
    expect(onSubmit).not.toHaveBeenCalled();
    await key("Enter");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("help opens a named dialog with the host content; no helpContent, no button", async () => {
    view = await mount(<QueryInput {...props({ helpContent: <p>字段前缀:标题:/TTL:</p> })} />);
    const help = q("query-help")!;
    expect(help.getAttribute("aria-label")).toBe("检索语法");
    await click(help);
    const panel = q("query-help-panel")!;
    expect(panel.getAttribute("role")).toBe("dialog");
    expect(panel.textContent).toContain("TTL:");
    await view.rerender(<QueryInput {...props({ expandable: false })} />);
    expect(q("query-help")).toBeNull();
    expect(q("query-expand")).toBeNull();
  });

  it("labels and locale", async () => {
    view = await mount(<QueryInput {...props({ locale: "en", labels: { submit: "Go" }, placeholder: "Keywords" })} />);
    expect(q("query-submit")!.textContent).toBe("Go");
    expect(q("query-reset")!.textContent).toBe("Reset");
    expect(input().placeholder).toBe("Keywords");
  });
});

describe("QueryInput 对齐与 trailing", () => {
  const classesOf = (el: Element | null) => (el instanceof HTMLElement ? el.className.split(/\s+/) : []);
  const part = (name: string) => document.querySelector(`[data-part="${name}"]`);

  it("single-line box is the control height; actions sit on that first-line band; trailing follows 重置", async () => {
    view = await mount(
      <QueryInput
        {...props({
          helpContent: <p>字段前缀</p>,
          trailing: <Button testId="query-extra">更多条件</Button>,
        })}
      />,
    );
    const box = part("query-input-box")!;
    const row = part("query-input-row")!;
    const actions = part("query-input-actions")!;
    const extra = q("query-extra")!;
    expect(classesOf(box)).toEqual(expect.arrayContaining(["h-8"]));
    expect(classesOf(box)).not.toContain("min-h-8");
    expect(classesOf(box)).toContain("min-w-[min(100%,24rem)]");
    expect(classesOf(q("query-submit"))).toContain("h-8");
    expect(classesOf(q("query-reset"))).toContain("h-8");
    expect(classesOf(q("query-help"))).toContain("h-8");
    expect(classesOf(extra)).toContain("h-8");
    expect(classesOf(actions)).toEqual(expect.arrayContaining(["flex-wrap", "items-center", "gap-2", "max-w-full"]));
    expect(classesOf(actions)).not.toContain("h-8");
    expect(classesOf(row)).toEqual(expect.arrayContaining(["flex-wrap", "items-start", "gap-2"]));
    expect(classesOf(row)).not.toContain("items-center");
    expect(actions.contains(extra)).toBe(true);
    expect(q("query-reset")!.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(q("query-help")!.compareDocumentPosition(q("query-submit")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("expanded box grows; action buttons stay on the first-line h-8 band", async () => {
    view = await mount(<QueryInput {...props({ defaultExpanded: true, trailing: <Button testId="query-extra">更多条件</Button> })} />);
    expect(classesOf(part("query-input-box"))).not.toContain("h-8");
    expect(classesOf(part("query-input-actions"))).toEqual(expect.arrayContaining(["flex-wrap", "items-center"]));
    expect(classesOf(part("query-input-actions"))).not.toContain("h-8");
    expect(classesOf(part("query-input-row"))).toContain("items-start");
    expect(classesOf(part("query-input-row"))).not.toContain("items-center");
    expect(classesOf(q("query-submit"))).toContain("h-8");
    expect(q("query-reset")!.compareDocumentPosition(q("query-extra")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("row buttons stay md even inside a sm ControlSizeProvider", async () => {
    view = await mount(
      <ControlSizeProvider size="sm">
        <QueryInput {...props({ helpContent: <p>x</p>, trailing: <Button testId="query-extra">更多条件</Button> })} />
      </ControlSizeProvider>,
    );
    for (const id of ["query-submit", "query-reset", "query-help", "query-extra"]) {
      expect(classesOf(q(id))).toContain("h-8");
      expect(classesOf(q(id))).not.toContain("h-6");
    }
  });

  it("360px container: action group wraps; md buttons stay inside the container", async () => {
    const trailing = ["Export", "Online", "Advanced", "Saved"] as const;
    view = await mount(
      <div style={{ width: 360 }} data-test-id="query-narrow">
        <QueryInput
          {...props({
            locale: "en",
            helpContent: <p>syntax</p>,
            trailing: trailing.map((label) => (
              <Button key={label} testId={`query-${label.toLowerCase()}`}>
                {label}
              </Button>
            )),
          })}
        />
      </div>,
    );
    const actions = part("query-input-actions")!;
    expect(q("query-narrow")!.contains(actions)).toBe(true);
    expect(classesOf(actions)).toEqual(expect.arrayContaining(["flex-wrap", "items-center", "gap-2", "max-w-full", "min-w-0", "[&>*]:shrink-0"]));
    expect(classesOf(actions)).not.toContain("h-8");
    expect(classesOf(actions)).not.toContain("flex-nowrap");
    const buttons = [...actions.querySelectorAll("button")];
    expect(buttons).toHaveLength(2 + trailing.length + 1);
    for (const button of buttons) {
      expect(classesOf(button)).toContain("h-8");
      expect(classesOf(button)).not.toContain("h-6");
    }
    // happy-dom 无排版:按 md 标签自然宽在 360px 里折行;单行必溢出,折后每颗都不超出容器。
    const natural = (el: HTMLElement) => {
      const label = el.textContent?.replace(/\s+/g, "") ?? "";
      return label ? 24 + label.length * 12 : 32;
    };
    const gap = 8;
    const widths = buttons.map(natural);
    expect(Math.max(...widths)).toBeLessThanOrEqual(360);
    expect(widths.reduce((sum, width, index) => sum + width + (index ? gap : 0), 0)).toBeGreaterThan(360);
    let x = 0;
    let rows = 1;
    for (const width of widths) {
      if (x > 0 && x + width > 360) {
        x = 0;
        rows += 1;
      }
      expect(x + width).toBeLessThanOrEqual(360);
      x += width + gap;
    }
    expect(rows).toBeGreaterThan(1);
  });
});
