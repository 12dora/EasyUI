// @vitest-environment happy-dom
/**
 * 用户风险:单元格里的单号链接按钮 / HoverCard 长名称不裁剪,长文字画进右邻列;
 * 反过来动作条 / 编辑器 / 紧凑排序按钮被裁掉,尾部按钮看不见也点不到。
 * 放开裁剪靠 `<td>` 上的显式标记(`data-cell`,见 cell-controls.ts)与几个结构标记,不在每格里用 `:has()` 查按钮。
 * 这里把表体裁剪规则的选择器放到典型单元格 DOM 上查,钉住每种格子里哪些盒子会被裁剪(与改用标记之前一致)。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "table.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** 表体里设 `overflow: hidden` 的规则的选择器(去掉 @layer 外壳)。 */
const CLIP_RULES = Array.from(css.replace(/@layer components \{/g, "").matchAll(/([^{}]+)\{([^}]*)\}/g))
  .filter((match) => match[1]!.includes(".ant-table-tbody") && /overflow:\s*hidden/.test(match[2]!))
  .map((match) => match[1]!.replace(/\s+/g, " ").trim());

const CELL_RULE = CLIP_RULES.find((selector) => selector.includes("td.ant-table-cell:not( .ant-table-cell-fix-start-shadow"))!;
const WRAPPER_RULE = CLIP_RULES.find((selector) => selector.includes("> :not(button"))!;
const LABEL_RULE = CLIP_RULES.find((selector) => selector.includes('[data-part="row-actions"] *') && selector.includes("> span"))!;

function cell(id: string, html: string, attrs = ""): string {
  return `<tr class="ant-table-row"><td id="${id}" class="ant-table-cell" ${attrs}>${html}</td></tr>`;
}

function mountCells(rows: string): void {
  document.body.innerHTML = `<div class="eui-table"><table><tbody class="ant-table-tbody">${rows}</tbody></table></div>`;
}

const hits = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).map((el) => el.id).filter(Boolean);

/** 按顶层逗号拆选择器列表(括号里的逗号不拆)。 */
function splitTopLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts;
}

/**
 * 按钮标签规则:happy-dom 不认 `:not()` 里的复合选择器(`[data-part="row-actions"] *`),
 * 这里把「基选择器 + :not(排除项…)」拆开,逐项用 `matches` 判断,语义与浏览器一致。
 */
function labelHits(rule: string): string[] {
  const first = splitTopLevel(rule)[0]!;
  const marker = ':is(button, [role="button"]):not(';
  const at = first.indexOf(marker);
  const base = first.slice(0, at + marker.length - ":not(".length);
  const exclusions = splitTopLevel(first.slice(at + marker.length, -1));
  return Array.from(document.querySelectorAll<HTMLElement>(base))
    .filter((el) => !exclusions.some((exclusion) => el.matches(exclusion)))
    .map((el) => el.id)
    .filter(Boolean);
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("table.css 表体裁剪", () => {
  it("裁剪规则里没有 :has()(每格的后代 / 兄弟查询)", () => {
    expect(CLIP_RULES.length).toBeGreaterThanOrEqual(3);
    for (const selector of CLIP_RULES) expect(selector).not.toContain(":has(");
    expect(CELL_RULE && WRAPPER_RULE && LABEL_RULE).toBeTruthy();
  });

  it("单元格:普通格裁剪;动作格 / 编辑格 / 控件格 / 拖柄格不裁剪", () => {
    mountCells(
      cell("plain", "<span>长单号</span>") +
        cell("actions", '<div data-part="row-actions"><button>编辑</button><button>删除</button></div>', 'data-cell="actions"') +
        cell("editable", '<div data-part="editable-cell"><input></div>', 'data-cell="editable"') +
        cell("controls", "<span><button>通过</button><button>退回</button></span>", 'data-cell="controls"') +
        cell("sort", '<span data-part="sort-move"><button>上</button><button>下</button></span>', 'data-part="sort-column"'),
    );
    expect(hits(CELL_RULE)).toEqual(["plain"]);
  });

  it("包装:普通格的直接内容与不换行文字裁剪;动作条、紧凑排序按钮、编辑格与控件格的内容不裁剪", () => {
    mountCells(
      cell("p", '<span id="w-plain">长单号</span><span><i id="nw-plain" class="whitespace-nowrap">码</i></span>') +
        cell("a", '<div id="w-actions" data-part="row-actions"><span id="nw-in-actions" class="whitespace-nowrap">x</span></div>', 'data-cell="actions"') +
        cell("e", '<div id="w-editable" data-part="editable-cell"><span id="nw-editable" class="whitespace-nowrap">x</span></div>', 'data-cell="editable"') +
        cell("c", '<span id="w-controls"><button>通过</button><button>退回</button></span>', 'data-cell="controls"') +
        cell("s", '<span id="w-sort" data-part="sort-move"><button>上</button><button>下</button></span>', 'data-part="sort-column"') +
        cell("f", '<div id="w-stack" data-part="field-stack"></div><button id="w-button">单号</button>'),
    );
    // 动作条里的不换行文字同改用标记之前:照常裁剪(动作格只放开格本身与动作条包装)。
    expect(hits(WRAPPER_RULE).sort()).toEqual(["nw-in-actions", "nw-plain", "w-plain"]);
  });

  it("按钮标签:单个文字按钮裁剪省略;动作条、紧凑排序、控件格、Space 组、跟在控件后的按钮不动;编辑格里的单个按钮照常", () => {
    mountCells(
      cell("p", '<button id="b-single"><span>合同号</span></button>') +
        cell("a", '<div data-part="row-actions"><button id="b-actions">编辑</button></div>', 'data-cell="actions"') +
        cell("e", '<div data-part="editable-cell"><button id="b-editable">选择</button></div>', 'data-cell="editable"') +
        cell("c", '<span><button id="b-controls">通过</button></span>', 'data-cell="controls"') +
        cell("s", '<span data-part="sort-move"><button id="b-up">上</button><button id="b-down">下</button></span>', 'data-part="sort-column"') +
        cell("h", '<button id="b-handle">拖</button>', 'data-part="sort-column"') +
        cell("g", '<a href="#x">查看</a><button id="b-after-link">下载</button>') +
        cell("sp", '<div class="ant-space"><div class="ant-space-item"><button id="b-space-1">甲</button></div><span class="ant-space-item-split">|</span><div class="ant-space-item"><button id="b-space-2">乙</button></div></div>') +
        cell("sw", '<button id="b-switch" role="switch">开</button><button id="b-icon" class="ant-btn-icon-only">i</button>'),
    );
    const buttons = labelHits(LABEL_RULE);
    expect(buttons.sort()).toEqual(["b-editable", "b-handle", "b-single"]);
    const body = /\) > span\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(body).toContain("text-overflow: ellipsis;");
    expect(body).toContain("white-space: nowrap;");
  });
});
