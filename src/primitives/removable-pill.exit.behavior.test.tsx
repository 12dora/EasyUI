// @vitest-environment happy-dom
/**
 * 用户风险:删掉一个胶囊(已存筛选、已选项)时它瞬间消失,同一行其余胶囊跳位;退场途中还能被点到。
 * 宿主用 usePresenceList 驱动 `exiting` / `onExited`:胶囊先收起(inert)再移除;不传则不包收起容器。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_PRESETS } from "../motion-policy";
import { RemovablePill } from "./removable-pill";
import { usePresenceList } from "./use-presence-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);
let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

interface Tag {
  id: string;
}

const keyOf = (tag: Tag) => tag.id;

function Row({ tags, motion }: { tags: Tag[]; motion?: "none" }) {
  const entries = usePresenceList(tags, keyOf, { motion });
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(({ key, item, exiting, onExited }) => (
        <RemovablePill key={key} label={item.id} exiting={exiting} onExited={onExited} motion={motion} onRemove={() => undefined} testId={`p-${item.id}`} />
      ))}
    </div>
  );
}

const ids = (host: ParentNode): (string | null)[] =>
  Array.from(host.querySelectorAll("[data-part='removable-pill']")).map((node) => node.getAttribute("data-test-id"));

describe("RemovablePill 退场收起", () => {
  it("被删的胶囊先收起(inert)再移除,其余胶囊留在原位", async () => {
    view = await mount(<Row tags={[{ id: "a" }, { id: "b" }, { id: "c" }]} />);
    await view.rerender(<Row tags={[{ id: "a" }, { id: "c" }]} />);
    expect(ids(view.host)).toEqual(["p-a", "p-b", "p-c"]);
    const collapse = view.host.querySelector<HTMLElement>("[data-test-id='p-b-collapse']");
    expect(collapse?.getAttribute("data-open")).toBe("false");
    expect(collapse?.hasAttribute("inert")).toBe(true);
    expect(view.host.querySelector("[data-test-id='p-a-collapse']")?.getAttribute("data-open")).toBe("true");
    // 展开时不裁剪焦点环 / 外扩热区(收起中才裁剪)。
    expect(view.host.querySelector("[data-test-id='p-a-collapse']")?.className).toContain("easy-collapse-overflow-open");
    // 静止布局中性:胶囊在 flex 内层里(inline-flex 直接放进块里会多出行盒 strut,把行撑高 1~2px)。
    const pill = view.host.querySelector("[data-test-id='p-a']");
    expect(pill?.parentElement?.className.split(/\s+/)).toContain("flex");
    expect(pill?.parentElement?.parentElement?.className).toContain("easy-collapse-inner");
    await settle(exitMs + 40);
    expect(ids(view.host)).toEqual(["p-a", "p-c"]);
  });

  it("motion none:立即移除,不收起", async () => {
    view = await mount(<Row motion="none" tags={[{ id: "a" }, { id: "b" }]} />);
    await view.rerender(<Row motion="none" tags={[{ id: "a" }]} />);
    expect(ids(view.host)).toEqual(["p-a"]);
  });

  it("减少动态:立即移除", async () => {
    installReducedMotion(true);
    view = await mount(<Row tags={[{ id: "a" }, { id: "b" }]} />);
    await view.rerender(<Row tags={[{ id: "a" }]} />);
    expect(ids(view.host)).toEqual(["p-a"]);
  });

  it("没传 exiting:不包收起容器(DOM 与之前一致)", async () => {
    view = await mount(<RemovablePill label="a" onRemove={() => undefined} testId="p" />);
    expect(view.host.querySelector(".easy-collapse")).toBeNull();
    expect(view.host.firstElementChild?.getAttribute("data-part")).toBe("removable-pill");
  });
});
