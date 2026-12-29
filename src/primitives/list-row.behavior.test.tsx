// @vitest-environment happy-dom
/**
 * 用户风险:列表里有的行带复选框、有的带圆点 / 图标 / 头像、有的什么都没有 —— 若前导宽度由行自己决定,
 * 标题起点就会参差不齐;前导控件若不在首行居中,有辅助行时会往下掉。这些只在视觉上出错,这里用
 * class / CSS 变量钉住「宽度由 List 统一给出、每行都有前导格、前导盒高 = 首行行盒」。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { List, LIST_LEADING_PX, ListRow, type ListLeadingWidth, type ListRowLeading, type ListRowLinkArgs, type ListSize } from "./list-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode): Promise<HTMLDivElement> {
  view = await mount(node);
  return view.host;
}

function part(host: ParentNode, name: string): HTMLElement {
  const element = host.querySelector(`[data-part='${name}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${name}']`);
  return element;
}

function parts(host: ParentNode, name: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(`[data-part='${name}']`));
}

const LEADINGS: ListRowLeading[] = [
  { kind: "checkbox", checked: false, onChange: () => undefined, label: "选择" },
  { kind: "dot", tone: "warning" },
  { kind: "icon", icon: <svg /> },
  { kind: "avatar", name: "王小明" },
];

const SIZES: ListSize[] = ["sm", "md", "lg"];
const KINDS: ListLeadingWidth[] = ["none", "control", "icon", "avatar"];

describe("List 统一前导列宽", () => {
  it("前导列宽表:control 14/14/16,icon 16/16/20,avatar 20/24/32,none 恒为 0", () => {
    expect(LIST_LEADING_PX.control).toEqual({ sm: 14, md: 14, lg: 16 });
    expect(LIST_LEADING_PX.icon).toEqual({ sm: 16, md: 16, lg: 20 });
    expect(LIST_LEADING_PX.avatar).toEqual({ sm: 20, md: 24, lg: 32 });
    expect(LIST_LEADING_PX.none).toEqual({ sm: 0, md: 0, lg: 0 });
  });

  for (const size of SIZES) {
    for (const kind of KINDS) {
      it(`size=${size} leading=${kind}:列表写入 --easy-list-leading,有宽度时才有 8px 间距`, async () => {
        const host = await render(
          <List leading={kind} size={size} testId="list">
            <ListRow title="甲" />
          </List>,
        );
        const list = byTestId(host, "list");
        const width = LIST_LEADING_PX[kind][size];
        expect(list.tagName).toBe("UL");
        expect(list.getAttribute("role")).toBe("list");
        expect(list.dataset.part).toBe("list");
        expect(list.style.getPropertyValue("--easy-list-leading")).toBe(`${width}px`);
        expect(list.style.getPropertyValue("--easy-list-gap")).toBe(width > 0 ? "8px" : "0px");
      });
    }
  }

  it("不同前导种类(含无前导)的行共用同一网格列定义与同一标题偏移,行内不写宽度", async () => {
    const host = await render(
      <List leading="avatar">
        {LEADINGS.map((leading) => (
          <ListRow key={leading.kind} leading={leading} title={leading.kind} meta="说明" />
        ))}
        <ListRow title="无前导" />
      </List>,
    );
    const rows = parts(host, "list-row");
    expect(rows).toHaveLength(5);
    const gridClasses = rows.map((row) => (row.firstElementChild as HTMLElement).className);
    for (const cls of gridClasses) {
      expect(cls).toContain("grid-cols-[var(--easy-list-leading)_minmax(0,1fr)_auto]");
      expect(cls).toContain("gap-x-0");
    }
    // 每一行都渲染前导格(无前导的行也占列),标题容器左内边距取列表变量。
    const leadingCells = parts(host, "list-row-leading");
    expect(leadingCells.map((cell) => cell.dataset.kind)).toEqual(["checkbox", "dot", "icon", "avatar", "none"]);
    for (const cell of leadingCells) expect(cell.getAttribute("style")).toBeNull();
    for (const content of parts(host, "list-row-content")) expect(content.className).toContain("pl-[var(--easy-list-gap)]");
  });

  it("可交互行的悬停外扩用 -mx-2 px-2 抵消,标题起点与静态行一致", async () => {
    const host = await render(
      <List leading="control">
        <ListRow title="链接" href="/a" />
        <ListRow title="按钮" onClick={() => undefined} />
        <ListRow title="静态" />
      </List>,
    );
    const link = part(host, "list-row-link");
    const button = part(host, "list-row-button");
    for (const element of [link, button]) {
      expect(element.className).toContain("-mx-2");
      expect(element.className).toContain("px-2");
    }
  });
});

describe("ListRow 尺寸", () => {
  const EXPECT: Record<ListSize, { row: string; title: string[]; box: string; meta: string; avatar: string }> = {
    sm: { row: "py-[min(var(--ui-list-row-py,4px),6px)]", title: ["text-body"], box: "h-[1.375rem]", meta: "text-caption", avatar: "size-5" },
    md: { row: "py-[var(--ui-list-row-py,10px)]", title: ["text-body"], box: "h-[1.375rem]", meta: "text-caption", avatar: "size-6" },
    lg: { row: "py-3", title: ["text-body-plus"], box: "h-6", meta: "text-body", avatar: "size-8" },
  };

  for (const size of SIZES) {
    it(`size=${size}:行内边距、标题 token + 行盒、前导盒高、辅助行字号、头像尺寸`, async () => {
      const host = await render(
        <List leading="avatar" size={size}>
          <ListRow leading={{ kind: "avatar", name: "王小明" }} title="标题" meta="说明" />
        </List>,
      );
      const expected = EXPECT[size];
      const row = part(host, "list-row");
      expect(row.dataset.size).toBe(size);
      expect((row.firstElementChild as HTMLElement).className.split(/\s+/)).toContain(expected.row);
      const titleClasses = part(host, "list-row-title").className.split(/\s+/);
      for (const cls of expected.title) expect(titleClasses).toContain(cls);
      const leading = part(host, "list-row-leading");
      expect(leading.className.split(/\s+/)).toEqual(expect.arrayContaining([expected.box, "items-center", "justify-center", "self-start"]));
      expect(part(host, "list-row-meta").className.split(/\s+/)).toContain(expected.meta);
      expect(part(host, "list-row-avatar").className.split(/\s+/)).toContain(expected.avatar);
    });
  }

  it("默认 md;List 之外单独使用的行也按 md 排版", async () => {
    const host = await render(<ListRow title="孤行" />);
    expect(part(host, "list-row").dataset.size).toBe("md");
    expect(part(host, "list-row-leading").className).toContain("h-[1.375rem]");
  });

  it("小头像只显示一个字,lg 显示两字", async () => {
    const host = await render(
      <>
        <List size="md" leading="avatar">
          <ListRow leading={{ kind: "avatar", name: "王小明" }} title="甲" />
        </List>
        <List size="lg" leading="avatar">
          <ListRow leading={{ kind: "avatar", name: "王小明" }} title="乙" />
        </List>
      </>,
    );
    expect(parts(host, "list-row-avatar").map((el) => el.textContent)).toEqual(["小", "小明"]);
  });
});

describe("ListRow 行为", () => {
  it("复选框:勾选回调收到新值,可读名称来自 label", async () => {
    const onChange = vi.fn();
    const host = await render(
      <List leading="control">
        <ListRow leading={{ kind: "checkbox", checked: false, onChange, label: "选择甲" }} title="甲" testId="row" />
      </List>,
    );
    const checkbox = byTestId(host, "row-checkbox") as HTMLInputElement;
    expect(checkbox.type).toBe("checkbox");
    expect(checkbox.getAttribute("aria-label")).toBe("选择甲");
    expect(checkbox.className).toContain("size-4");
    await click(checkbox);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("href:默认渲染 <a>,给了 renderLink 时整行交给宿主链接", async () => {
    const renderLink = vi.fn(({ href, className, children }: ListRowLinkArgs) => (
      <a href={href} className={className} data-router-link="">
        {children}
      </a>
    ));
    const host = await render(
      <List>
        <ListRow title="默认" href="/plain" testId="plain" />
        <ListRow title="路由" href="/routed" renderLink={renderLink} testId="routed" meta="说明" />
      </List>,
    );
    const plain = byTestId(host, "plain").querySelector("a");
    expect(plain?.getAttribute("href")).toBe("/plain");
    expect(renderLink).toHaveBeenCalledTimes(1);
    const routed = byTestId(host, "routed").querySelector("a[data-router-link]") as HTMLAnchorElement;
    expect(routed.getAttribute("href")).toBe("/routed");
    expect(routed.className).toContain("grid-cols-[var(--easy-list-leading)_minmax(0,1fr)_auto]");
    expect(routed.querySelector("[data-part='list-row-title']")?.textContent).toBe("路由");
  });

  it("onClick 无 href:整行是按钮", async () => {
    const onClick = vi.fn();
    const host = await render(
      <List>
        <ListRow title="甲" onClick={onClick} />
      </List>,
    );
    const button = part(host, "list-row-button");
    expect(button.tagName).toBe("BUTTON");
    await click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("标题首行盒是固定行高(与右侧首行同一 lineBox),标题里的 xs 链接按钮居中外溢、不撑高行", async () => {
    const host = await render(
      <List size="sm">
        <ListRow title={<button type="button" className="h-6">链接</button>} />
      </List>,
    );
    const title = part(host, "list-row-title");
    expect(title.className.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "h-[1.375rem]", "items-center", "overflow-visible"]));
    expect(title.className).not.toContain("min-h");
  });

  it("标题与辅助行单行截断,右侧不换行且等宽数字,右侧说明在数值下方", async () => {
    const host = await render(
      <List>
        <ListRow title="很长的标题" meta="很长的说明" trailing="1,200" trailingMeta="较上月" />
      </List>,
    );
    const title = part(host, "list-row-title");
    expect(title.firstElementChild?.className).toContain("truncate");
    expect(part(host, "list-row-meta").className).toContain("truncate");
    expect(part(host, "list-row-content").className).toContain("min-w-0");
    const trailing = part(host, "list-row-trailing");
    expect(trailing.className.split(/\s+/)).toEqual(expect.arrayContaining(["whitespace-nowrap", "tabular-nums", "text-right", "flex-col"]));
    expect(part(host, "list-row-trailing-meta").textContent).toBe("较上月");
  });

  it("divided 给列表加分隔线;圆点带色调", async () => {
    const host = await render(
      <List divided testId="list">
        <ListRow leading={{ kind: "dot", tone: "danger" }} title="甲" />
      </List>,
    );
    expect(byTestId(host, "list").className).toContain("divide-y");
    expect(part(host, "list-row-dot").dataset.tone).toBe("danger");
  });
});

describe("ListRow below", () => {
  it("缺省时 DOM 不变:li 下只有行本身,无收起容器、无 below", async () => {
    const host = await render(
      <List leading="control">
        <ListRow leading={{ kind: "dot", tone: "warning" }} title="合同审批" meta="王小明" />
      </List>,
    );
    const li = part(host, "list-row");
    expect(li.children).toHaveLength(1);
    expect(li.firstElementChild?.className).toContain("grid");
    expect(li.querySelector(".easy-collapse")).toBeNull();
    expect(parts(host, "list-row-below")).toHaveLength(0);
    expect(li.hasAttribute("data-exiting")).toBe(false);
  });

  it("below 渲染在行网格之后,左缘与标题对齐", async () => {
    const host = await render(
      <List leading="control">
        <ListRow title="发货单 SO-0012" below={<span>待财务确认</span>} />
      </List>,
    );
    const li = part(host, "list-row");
    const below = part(host, "list-row-below");
    expect(li.lastElementChild).toBe(below);
    expect(below.className).toContain("pl-[calc(var(--easy-list-leading)+var(--easy-list-gap))]");
    expect(below.textContent).toBe("待财务确认");
  });

  const BELOW_PADDING: Record<ListSize, { row: string; below: string }> = {
    sm: { row: "py-[min(var(--ui-list-row-py,4px),6px)]", below: "pb-[min(var(--ui-list-row-py,4px),6px)]" },
    md: { row: "py-[var(--ui-list-row-py,10px)]", below: "pb-[var(--ui-list-row-py,10px)]" },
    lg: { row: "py-3", below: "pb-3" },
  };

  for (const size of SIZES) {
    it(`size=${size}:below 下内边距 = 行内边距,按钮不贴下一行分隔线;不加上内边距`, async () => {
      const host = await render(
        <List size={size} divided>
          <ListRow title="发货单 SO-0012" below={<button type="button">审核并制单</button>} />
          <ListRow title="发货单 SO-0013" />
        </List>,
      );
      const expected = BELOW_PADDING[size];
      const below = part(host, "list-row-below");
      const classes = below.className.split(/\s+/);
      expect(classes).toContain(expected.below);
      expect(classes.some((cls) => /^(pt|py)-/.test(cls))).toBe(false);
      // 行内容与 below 的间距仍是网格自己的下内边距,与行的上内边距同值
      const grid = below.previousElementSibling as HTMLElement;
      expect(grid.className.split(/\s+/)).toContain(expected.row);
    });
  }

  it("退场收起时 below 的下内边距在收起容器内,随整行一起收起", async () => {
    const host = await render(
      <List>
        <ListRow title="发货单 SO-0012" exiting onExited={() => undefined} below={<button type="button">写入 ERP</button>} />
      </List>,
    );
    const below = part(host, "list-row-below");
    expect(below.closest(".easy-collapse")).not.toBeNull();
    expect(below.className).toContain("pb-[var(--ui-list-row-py,10px)]");
  });
});

describe("ListRow 右侧首行不撑高行", () => {
  const LINE_BOX: Record<ListSize, string> = { sm: "h-[1.375rem]", md: "h-[1.375rem]", lg: "h-6" };

  for (const size of SIZES) {
    it(`size=${size}:右侧首行盒高 = 标题行盒(与前导格同一类),控件居中、外溢可见`, async () => {
      const host = await render(
        <List size={size} leading="avatar">
          <ListRow
            leading={{ kind: "avatar", name: "王小明" }}
            title="其他"
            trailing={
              <>
                <button type="button" className="h-6">编辑</button>
                <button type="button" className="h-6">删除</button>
              </>
            }
          />
        </List>,
      );
      const main = part(host, "list-row-trailing-main");
      const classes = main.className.split(/\s+/);
      // 固定高(h-*),不是 min-h:24px 控件不改变单行行高。
      expect(classes).toEqual(expect.arrayContaining(["flex", LINE_BOX[size], "items-center", "justify-end", "overflow-visible"]));
      expect(classes.some((cls) => cls.startsWith("min-h-"))).toBe(false);
      expect(part(host, "list-row-leading").className.split(/\s+/)).toContain(LINE_BOX[size]);
      // 内层仍是行内排版(文字间空格保留),leading-none 让内层高度只取内容本身。
      const inner = main.firstElementChild as HTMLElement;
      expect(inner.tagName).toBe("SPAN");
      expect(inner.className).toBe("leading-none");
      expect(inner.querySelectorAll("button")).toHaveLength(2);
    });
  }

  it("纯文字右侧与 trailingMeta:首行盒带标题字号,说明行仍在下方、不进首行盒", async () => {
    const host = await render(
      <List size="sm">
        <ListRow title="甲" trailing="¥ 1,200" trailingMeta="较上月" />
        <ListRow title="乙" trailingMeta="10:30" />
      </List>,
    );
    const mains = parts(host, "list-row-trailing-main");
    expect(mains).toHaveLength(1);
    expect(mains[0]?.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-body", "text-ink"]));
    expect(mains[0]?.textContent).toBe("¥ 1,200");
    const metas = parts(host, "list-row-trailing-meta");
    expect(metas.map((meta) => meta.textContent)).toEqual(["较上月", "10:30"]);
    for (const meta of metas) {
      expect(meta.closest("[data-part='list-row-trailing-main']")).toBeNull();
      expect(meta.parentElement?.dataset.part).toBe("list-row-trailing");
    }
  });

  it("空的 trailing(null / false / \"\")不挂首行盒,trailingMeta 不被推到第二行;0 照常显示", async () => {
    const host = await render(
      <List>
        <ListRow title="空" trailing={null} trailingMeta="10:30" testId="null" />
        <ListRow title="假" trailing={false} testId="false" />
        <ListRow title="空串" trailing="" trailingMeta="" testId="empty" />
        <ListRow title="零" trailing={0} testId="zero" />
      </List>,
    );
    const inRow = (id: string, name: string) => byTestId(host, id).querySelector(`[data-part='${name}']`);
    expect(inRow("null", "list-row-trailing-main")).toBeNull();
    expect(inRow("null", "list-row-trailing-meta")?.textContent).toBe("10:30");
    expect((inRow("null", "list-row-trailing") as HTMLElement).firstElementChild?.getAttribute("data-part")).toBe("list-row-trailing-meta");
    expect(inRow("false", "list-row-trailing")).toBeNull();
    expect(inRow("empty", "list-row-trailing")).toBeNull();
    expect(inRow("zero", "list-row-trailing-main")?.textContent).toBe("0");
  });

  it("可收起的行:收起容器展开时不裁剪(easy-collapse-overflow-open),右侧控件焦点环不被切", async () => {
    const host = await render(
      <List>
        <ListRow title="甲" trailing={<button type="button">编辑</button>} exiting={false} onExited={() => undefined} />
      </List>,
    );
    const collapse = part(host, "list-row").querySelector<HTMLElement>(".easy-collapse");
    expect(collapse?.className.split(/\s+/)).toEqual(expect.arrayContaining(["easy-collapse-overflow-open", "-mx-2"]));
  });
});

describe("列表行头像图片", () => {
  it("安全地址渲染图片,加载失败退回取字", async () => {
    const host = await render(<ListRow leading={{ kind: "avatar", name: "王小明", src: "https://example.com/broken.png" }} title="标题" />);
    expect(part(host, "list-row-avatar").tagName).toBe("IMG");
    await act(async () => {
      part(host, "list-row-avatar").dispatchEvent(new Event("error"));
    });
    expect(part(host, "list-row-avatar").tagName).toBe("SPAN");
    expect(part(host, "list-row-avatar").getAttribute("aria-label")).toBe("王小明");
  });

  it("不安全地址不渲染 img", async () => {
    const host = await render(<ListRow leading={{ kind: "avatar", name: "王小明", src: "//evil.example/a.png" }} title="标题" />);
    expect(part(host, "list-row-avatar").tagName).toBe("SPAN");
  });
});
