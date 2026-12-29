// @vitest-environment happy-dom
/**
 * User risk: 单选行若只是可点的 div,键盘用户无法用方向键切换、读屏听不出「已选中 / 共几项」;
 * 禁用行没有原因,用户不知道为何点不动。这里钉住:原生 radio 语义、选中外观、禁用原因接线、testId 与读屏名。
 */
import { act } from "react";
import { Form, type FormInstance } from "antd";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖,不构成运行时的层级反向引用)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { ChoiceList, type ChoiceOption } from "./choice-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const OPTIONS: ChoiceOption[] = [
  { value: "a", title: "快递", description: "1–3 天送达" },
  { value: "b", title: "物流专线" },
  { value: "c", title: "上门自提", disabled: true, disabledReason: "仓库未开放" },
];

function radio(testId: string): HTMLInputElement {
  return byTestId(view!.host, testId) as HTMLInputElement;
}

describe("ChoiceList", () => {
  it("原生 radio 组:同 name、视觉隐藏;选中行 border-action bg-action-soft,圆点有实心", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} testId="ship" />);
    const a = radio("ship-a");
    const b = radio("ship-b");
    expect(a.type).toBe("radio");
    expect(a.name).toBe(b.name);
    expect(a.name).not.toBe("");
    expect(a.classList.contains("sr-only")).toBe(true);
    expect(a.checked).toBe(true);
    const row = byTestId(view.host, "ship-a-row");
    expect(row.classList.contains("border-action")).toBe(true);
    expect(row.classList.contains("bg-action-soft")).toBe(true);
    expect(row.querySelector("[data-part='dot'] span")).not.toBeNull();
    expect(byTestId(view.host, "ship-b-row").classList.contains("bg-action-soft")).toBe(false);
  });

  it("圆点 16px、内点 6px(与 14px 版相比在 36px 行里不再发虚)", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} testId="ship" />);
    const dot = byTestId(view.host, "ship-a-row").querySelector("[data-part='dot']") as HTMLElement;
    expect(dot.className).toContain("size-4");
    expect(dot.className).not.toContain("size-3.5");
    expect(dot.querySelector("span")?.className).toContain("size-1.5");
  });

  it("点行选中,回调值;禁用行点不动且带原因(挂到 aria-describedby)", async () => {
    const onChange = vi.fn();
    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={onChange} testId="ship" />);
    await act(async () => byTestId(view!.host, "ship-b-row").click());
    expect(onChange).toHaveBeenCalledWith("b");

    const c = radio("ship-c");
    expect(c.disabled).toBe(true);
    await act(async () => byTestId(view!.host, "ship-c-row").click());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(document.getElementById(c.getAttribute("aria-describedby") ?? "")?.textContent).toBe("仓库未开放");
  });

  it("说明挂到 radio 的 aria-describedby;没有说明的行不挂", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value={null} onChange={() => undefined} testId="ship" />);
    const a = radio("ship-a");
    expect(document.getElementById(a.getAttribute("aria-describedby") ?? "")?.textContent).toBe("1–3 天送达");
    expect(radio("ship-b").hasAttribute("aria-describedby")).toBe(false);
    expect(a.checked).toBe(false);
  });

  it("radio 的名称只取标题(aria-labelledby),说明与禁用原因只在描述里读一次", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value={null} onChange={() => undefined} testId="ship" />);
    const nameOf = (input: HTMLInputElement) =>
      (input.getAttribute("aria-labelledby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent).join(" ");
    expect(nameOf(radio("ship-a"))).toBe("快递");
    expect(nameOf(radio("ship-c"))).toBe("上门自提");
    expect(document.getElementById(radio("ship-c").getAttribute("aria-describedby") ?? "")?.textContent).toBe("仓库未开放");
  });

  it("radiogroup 读屏名:aria-label 优先,其次 aria-labelledby,缺省文案随 locale", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} aria-label="发货方式" testId="g" />);
    expect(byTestId(view.host, "g").getAttribute("role")).toBe("radiogroup");
    expect(byTestId(view.host, "g").getAttribute("aria-label")).toBe("发货方式");
    await view.unmount();

    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} aria-labelledby="ext" testId="g" />);
    expect(byTestId(view.host, "g").hasAttribute("aria-label")).toBe(false);
    expect(byTestId(view.host, "g").getAttribute("aria-labelledby")).toBe("ext");
    await view.unmount();

    view = await mount(
      <UiLocaleProvider locale="en">
        <ChoiceList options={OPTIONS} value="a" onChange={() => undefined} testId="g" />
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "g").getAttribute("aria-label")).toBe("Options");
    await view.unmount();

    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} labels={{ group: "方式" }} testId="g" />);
    expect(byTestId(view.host, "g").getAttribute("aria-label")).toBe("方式");
  });

  it("整组禁用:所有 radio disabled", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} disabled name="ship" testId="ship" />);
    expect(radio("ship-a").disabled).toBe(true);
    expect(radio("ship-b").disabled).toBe(true);
    expect(radio("ship-a").name).toBe("ship");
  });
});

describe("ChoiceList 紧凑行", () => {
  const LONG = "逐项复核后再提交的月度汇总任务";
  const COMPACT: ChoiceOption[] = [
    { value: "a", title: LONG, description: "每月 1 日发送", actions: <button type="button" data-test-id="rm-a">删除</button> },
    { value: "b", title: "空白任务" },
    { value: "c", title: "季度盘点", disabled: true, disabledReason: "数据来源已停用" },
  ];

  it("无边框单行、行间无缝;选中只换底色;字符串标题与说明带 title;操作在 label 外且不收缩", async () => {
    view = await mount(<ChoiceList options={COMPACT} value="a" onChange={() => undefined} variant="compact" testId="c" />);
    expect(byTestId(view.host, "c").className).not.toContain("gap-");
    const framed = byTestId(view.host, "c-a-row");
    const plain = byTestId(view.host, "c-b-row");
    for (const row of [framed, plain]) {
      const classes = row.className.split(/\s+/);
      expect(classes).toEqual(expect.arrayContaining(["min-h-9", "max-md:min-h-11", "pointer-coarse:min-h-11"]));
      expect(classes.filter((name) => name === "border" || name.startsWith("border-"))).toEqual([]);
      expect(row.getAttribute("data-variant")).toBe("compact");
    }
    expect(framed.classList.contains("bg-action-soft")).toBe(true);
    expect(plain.classList.contains("bg-action-soft")).toBe(false);
    expect(plain.tagName).toBe("LABEL");
    expect(framed.querySelector("[data-part='title']")!.getAttribute("title")).toBe(LONG);
    expect(framed.querySelector("[data-part='description']")!.getAttribute("title")).toBe("每月 1 日发送");
    expect(plain.querySelector("[data-part='description']")).toBeNull();
    expect(byTestId(view.host, "rm-a").closest("label")).toBeNull();
    expect(byTestId(view.host, "rm-a").parentElement!.classList.contains("shrink-0")).toBe(true);
    expect(radio("c-c").disabled).toBe(true);
    expect(radio("c-c").getAttribute("aria-describedby")).not.toBeNull();
  });
});

describe("ChoiceList 网格 / 按钮式", () => {
  it("layout=grid:组为网格,手机宽度单列,容器 ≥ @md 才分 columns 列;说明仍渲染", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value="a" onChange={() => undefined} layout="grid" columns={3} testId="g" />);
    const group = byTestId(view.host, "g");
    const cls = group.className.split(/\s+/);
    expect(cls).toEqual(expect.arrayContaining(["grid", "grid-cols-1", "@lg:grid-cols-3"]));
    expect(group.parentElement!.classList.contains("@container")).toBe(true);
    expect(byTestId(view.host, "g-a-row").querySelector("[data-part='description']")).not.toBeNull();
  });

  it("variant=button:无圆点、不渲染说明;选中 = 操作色浅底 + 深字;仍是原生 radio", async () => {
    view = await mount(<ChoiceList options={OPTIONS} value="b" onChange={() => undefined} variant="button" testId="btn" />);
    const row = byTestId(view.host, "btn-b-row");
    expect(row.querySelector("[data-part='dot']")).toBeNull();
    expect(byTestId(view.host, "btn-a-row").querySelector("[data-part='description']")).toBeNull();
    expect(radio("btn-a").getAttribute("aria-describedby")).toBeNull();
    expect(row.classList.contains("bg-action-soft")).toBe(true);
    expect(row.classList.contains("text-action-ink")).toBe(true);
    expect(radio("btn-b").type).toBe("radio");
    expect(byTestId(view.host, "btn").classList.contains("flex-wrap")).toBe(true);
    // 非网格不包 @container(收缩容器里不塌成 0 宽);禁用原因只给读屏
    expect(byTestId(view.host, "btn").parentElement!.classList.contains("@container")).toBe(false);
    expect(byTestId(view.host, "btn-c-row").querySelector("[data-part='disabled-reason']")!.classList.contains("sr-only")).toBe(true);
  });

  it("Form.Item 子节点契约:value / onChange 可不给;id、aria-describedby、aria-invalid 落到组上", async () => {
    const onChange = vi.fn();
    view = await mount(<ChoiceList options={OPTIONS} id="f-ship" aria-describedby="f-help" aria-invalid="true" testId="f" />);
    const group = byTestId(view.host, "f");
    expect(group.id).toBe("f-ship");
    expect(group.getAttribute("aria-describedby")).toBe("f-help");
    expect(group.getAttribute("aria-invalid")).toBe("true");
    expect(radio("f-a").checked).toBe(false);
    await view.unmount();
    view = await mount(<ChoiceList options={OPTIONS} onChange={onChange} testId="f" />);
    await act(async () => radio("f-b").click());
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("纯受控:放进 antd Form.Item,由其注入 value / onChange,点选后选中并写回表单", async () => {
    let form: FormInstance | undefined;
    function Host() {
      const [instance] = Form.useForm();
      form = instance;
      return (
        <Form form={instance} initialValues={{ ship: "a" }}>
          <Form.Item name="ship">
            <ChoiceList options={OPTIONS} testId="fi" />
          </Form.Item>
        </Form>
      );
    }
    view = await mount(<Host />);
    expect(radio("fi-a").checked).toBe(true);
    await act(async () => radio("fi-b").click());
    expect(radio("fi-b").checked).toBe(true);
    expect(form!.getFieldValue("ship")).toBe("b");
  });
});

describe("ChoiceList 行操作", () => {
  const onRemove = vi.fn();
  const remove = (testId: string) => (
    <button type="button" data-test-id={testId} onClick={onRemove}>
      删除
    </button>
  );
  const WITH_ACTIONS: ChoiceOption[] = [
    { value: "a", title: "快递" },
    { value: "b", title: "物流专线", actions: remove("rm-b") },
    { value: "c", title: "上门自提", disabled: true, actions: remove("rm-c") },
  ];

  it("没有操作的行仍是单个 label,结构与类名不变;有操作的行:label 与操作区并列,按钮不在 label 里", async () => {
    view = await mount(<ChoiceList options={WITH_ACTIONS} value="a" onChange={() => undefined} testId="ship" />);
    const plain = byTestId(view.host, "ship-a-row");
    expect(plain.tagName).toBe("LABEL");
    expect(plain.className).toBe(
      "relative flex items-start gap-2.5 rounded-[var(--radius-control)] border px-3 py-2.5 transition-colors " +
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[rgb(var(--amber))]/50 " +
        "cursor-pointer border-action bg-action-soft",
    );
    expect([...plain.children].map((child) => child.tagName)).toEqual(["INPUT", "SPAN", "SPAN"]);
    const framed = byTestId(view.host, "ship-b-row");
    expect(framed.tagName).toBe("DIV");
    expect([...framed.children].map((child) => child.tagName)).toEqual(["LABEL", "DIV"]);
    expect(framed.children[1].getAttribute("data-part")).toBe("actions");
    expect(byTestId(view.host, "rm-b").closest("label")).toBeNull();
    expect(framed.children[0].contains(radio("ship-b"))).toBe(true);
  });

  it("点操作或在操作上按键不选中该行;点文字区照常选中", async () => {
    const onChange = vi.fn();
    onRemove.mockClear();
    view = await mount(<ChoiceList options={WITH_ACTIONS} value="a" onChange={onChange} testId="ship" />);
    const button = byTestId(view.host, "rm-b");
    await act(async () => {
      for (const key of ["Enter", " ", "ArrowDown"]) button.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      button.click();
    });
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(radio("ship-b").checked).toBe(false);
    await act(async () => (byTestId(view!.host, "ship-b-row").querySelector("[data-part='title']") as HTMLElement).click());
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("禁用行:radio 不可选、只淡化文字区,操作仍可用", async () => {
    onRemove.mockClear();
    view = await mount(<ChoiceList options={WITH_ACTIONS} value="a" onChange={() => undefined} testId="ship" />);
    const row = byTestId(view.host, "ship-c-row");
    expect(radio("ship-c").disabled).toBe(true);
    expect(row.classList.contains("cursor-not-allowed")).toBe(true);
    expect(row.classList.contains("opacity-60")).toBe(false);
    expect(row.querySelector("label")!.classList.contains("opacity-60")).toBe(true);
    await act(async () => byTestId(view!.host, "rm-c").click());
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("variant=button 忽略 actions", async () => {
    view = await mount(<ChoiceList options={WITH_ACTIONS} value="a" onChange={() => undefined} variant="button" testId="btn" />);
    expect(byTestId(view.host, "btn-b-row").tagName).toBe("LABEL");
    expect(view.host.querySelector("[data-test-id='rm-b']")).toBeNull();
  });
});
