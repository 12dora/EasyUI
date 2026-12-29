// @vitest-environment happy-dom
/**
 * 用户风险:操作列里「当前选用」这类纯文字与其它行的 xs 按钮标签左右错位(文字贴着格边,按钮标签内缩 8px)。
 * 钉住:盒与 xs 按钮同高同内边距同描边宽,不可聚焦、无角色,文字过长单行省略,经 `actionsColumn` 渲染时落在 row-actions 容器里。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CONTROL_CLASS } from "../control-class-tokens";
import { Button } from "../primitives/button";
import { actionsColumn } from "./column-presets";
import { ClientTable } from "./client-table";
import { RowActionText } from "./row-action-text";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  current: boolean;
}

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const classes = (element: Element) => element.className.split(/\s+/);

describe("RowActionText", () => {
  it("盒与 xs Button 一致:同高、px-2、1px 透明描边、说明字、不换行", async () => {
    view = await mount(
      <div>
        <Button size="xs" testId="btn">设为选用</Button>
        <RowActionText testId="txt">当前选用</RowActionText>
      </div>,
    );
    const button = byTestId(view.host, "btn");
    const text = byTestId(view.host, "txt");
    expect(text.getAttribute("data-part")).toBe("row-action-text");
    for (const name of [CONTROL_CLASS.heightXS, "px-2", "text-caption", "whitespace-nowrap", "border", "inline-flex", "items-center"]) {
      expect(classes(button)).toContain(name);
      expect(classes(text)).toContain(name);
    }
    expect(classes(text)).toContain("border-transparent");
  });

  it("不可聚焦、无角色;文字包在可省略的盒里", async () => {
    view = await mount(<RowActionText testId="txt">当前选用</RowActionText>);
    const text = byTestId(view.host, "txt");
    expect(text.hasAttribute("tabindex")).toBe(false);
    expect(text.hasAttribute("role")).toBe(false);
    expect(text.textContent).toBe("当前选用");
    expect(text.firstElementChild?.className).toContain("truncate");
  });

  it("tone:default = 半粗正文色,muted = 次要灰", async () => {
    view = await mount(
      <div>
        <RowActionText testId="a">当前选用</RowActionText>
        <RowActionText testId="b" tone="muted">已停用</RowActionText>
      </div>,
    );
    expect(classes(byTestId(view.host, "a"))).toEqual(expect.arrayContaining(["font-medium", "text-ink"]));
    expect(classes(byTestId(view.host, "b"))).toContain("text-ink-soft");
    expect(classes(byTestId(view.host, "b"))).not.toContain("font-medium");
  });

  it("wrap:不再单行 —— 根节点无 whitespace-nowrap / 定高,标签可换行不省略,水平几何与单行一致", async () => {
    view = await mount(
      <div>
        <RowActionText testId="one">当前选用</RowActionText>
        <RowActionText testId="many" tone="muted" wrap>仅用于初译未通过时重译</RowActionText>
      </div>,
    );
    const one = byTestId(view.host, "one");
    const many = byTestId(view.host, "many");
    expect(classes(many)).not.toContain("whitespace-nowrap");
    expect(classes(many)).not.toContain(CONTROL_CLASS.heightXS);
    expect(classes(many)).toEqual(expect.arrayContaining(["min-h-[var(--ui-compact-row-h,1.5rem)]", "h-auto", "py-0.5", "px-2", "border", "border-transparent", "text-caption", "text-ink-soft"]));
    expect(classes(many.firstElementChild!)).toEqual(expect.arrayContaining(["whitespace-normal", "break-words", "text-center"]));
    expect(classes(many.firstElementChild!)).not.toContain("truncate");
    expect(classes(one)).toContain("whitespace-nowrap");
    expect(classes(one.firstElementChild!)).toContain("truncate");
  });

  it("操作列:有动作的行画链接,无动作的行画 note(弱化说明),都落在 row-actions 容器里", async () => {
    const rows: Row[] = [{ id: "a", current: true }, { id: "b", current: false }];
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        mobile="table"
        pagination={false}
        columns={[
          { title: "名称", key: "id", dataIndex: "id" },
          actionsColumn<Row>(
            { title: "操作", key: "ops" },
            { testId: "ops", items: (row) => (row.current ? [] : [{ key: "set", label: "设为选用", testId: "set" }]), note: (row) => (row.current ? "当前选用" : null) },
          ),
        ]}
        rows={rows}
      />,
    );
    expect(byTestId(view.host, "ops-note").closest("[data-part='row-actions']")).not.toBeNull();
    expect(byTestId(view.host, "ops-note").textContent).toBe("当前选用");
    expect(byTestId(view.host, "set").closest("[data-part='row-actions']")).not.toBeNull();
  });
});
