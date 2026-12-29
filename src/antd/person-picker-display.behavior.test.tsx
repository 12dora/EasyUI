// @vitest-environment happy-dom
/**
 * 用户风险:人员选择器按姓名、全拼、首字母搜人;预设丢了拼音列,「wxm」就搜不到王小明,
 * 命中也不会标出;团队写在姓名后,缺团队时不能留下孤零零的分隔符。渲染真实 antd Select。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker, type EntityPickerLabels } from "./entity-picker";
import { PERSON_PICKER_DISPLAY, personSubjectOf, renderPersonOption, type PersonDisplayRow } from "./person-picker-display";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: EntityPickerLabels = { placeholder: "选择人员", loading: "搜索中", empty: "无匹配人员", failed: "加载失败", unknown: "已删除或无权限", recent: "最近使用" };
const DEBOUNCE = 120;

type Person = PersonDisplayRow & { id: string };
const PEOPLE: Person[] = [
  { id: "p1", name: "王小明", name_pinyin: "wangxiaoming", name_pinyin_initials: "wxm", team: "华东销售" },
  { id: "p2", name: "李明", name_pinyin: "liming", name_pinyin_initials: "lm" },
];

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("personSubjectOf", () => {
  it("把后端的 name_pinyin / name_pinyin_initials 映射到检索主体,缺拼音列时只剩姓名", () => {
    expect(personSubjectOf(PEOPLE[0]!)).toEqual({ name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" });
    expect(personSubjectOf({ name: "张三" })).toEqual({ name: "张三", namePinyin: undefined, namePinyinInitials: undefined });
  });
});

describe("renderPersonOption", () => {
  it("有团队时姓名后写「 · 团队」,没有团队时不留分隔符", async () => {
    view = await mount(
      <div>
        <div data-test-id="with">{renderPersonOption(PEOPLE[0]!, { query: "" })}</div>
        <div data-test-id="without">{renderPersonOption(PEOPLE[1]!, { query: "" })}</div>
      </div>,
    );
    expect(view.host.querySelector("[data-test-id='with']")?.textContent).toBe("王小明 · 华东销售");
    expect(view.host.querySelector("[data-test-id='without']")?.textContent).toBe("李明");
  });
});

describe("PERSON_PICKER_DISPLAY in EntityPicker", () => {
  it("首字母能搜到人、命中标出、团队跟在姓名后", async () => {
    const load = vi.fn(async (query: string) => PEOPLE.filter((p) => !query || (p.name_pinyin_initials ?? "").includes(query)));
    view = await mount(
      <EntityPicker<Person> {...PERSON_PICKER_DISPLAY} load={load} labels={LABELS} debounceMs={DEBOUNCE} value={null} onChange={() => {}} />,
    );
    const select = view.host.querySelector<HTMLElement>(".ant-select")!;
    await act(async () => {
      select.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    await settle();
    const input = select.querySelector<HTMLInputElement>("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "wxm");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, DEBOUNCE + 10));
    });
    await settle();

    const options = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"));
    expect(options.map((el) => el.textContent)).toEqual(["王小明 · 华东销售"]);
    expect(options[0]?.querySelector("mark[data-part='hit']")).not.toBeNull();
    expect(PERSON_PICKER_DISPLAY.getLabel(PEOPLE[0]!)).toBe("王小明");
  });
});
