// @vitest-environment happy-dom
/**
 * 用户风险:390 宽手机顶栏里,短品牌名(logo + 「示例 CRM」)被紧凑切换器、铃铛、头像挤到截断。
 * happy-dom 不排版,这里钉住让位所依赖的类名;真实几何由陈列站 alignment.spec 的 390 用例量。
 */
import { afterEach, describe, expect, it } from "vitest";

import { EnterpriseBrandSlot } from "../enterprise/brand-slot";
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Topbar } from "./Topbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const classesOf = (el: Element): string[] => (el.getAttribute("class") ?? "").split(/\s+/);

describe("Topbar 手机让位", () => {
  it("动作槽默认 8px 组间距,行间距手机 gap-2、md 起 gap-4", async () => {
    view = await mount(<Topbar brand={<span>品牌</span>} actions={<span>动作</span>} testId="tb" />);
    expect(classesOf(byTestId(view.host, "tb-actions"))).toEqual(expect.arrayContaining(["gap-2", "shrink-[1000]"]));
    const row = byTestId(view.host, "tb-brand").parentElement as HTMLElement;
    expect(classesOf(row)).toEqual(expect.arrayContaining(["gap-2", "md:gap-4"]));
  });

  it("品牌位 logo→标题手机 gap-2,md 起 gap-3", async () => {
    view = await mount(<EnterpriseBrandSlot href="/" title="示例 CRM" logoSrc="/logo.png" testId="brand" />);
    const link = classesOf(byTestId(view.host, "brand"));
    expect(link).toEqual(expect.arrayContaining(["gap-2", "md:gap-3"]));
    expect(link).not.toContain("gap-3");
  });
});
