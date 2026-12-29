/**
 * 用户风险:列表里「负责人 / 权限组」多值拼接各页自己写分隔符与占位,空值混进来出现「张三、、李四」或空白格。
 * 这里钉住:空值被丢掉、分隔符随语言、全空给占位,且显式选项优先。
 */
import { describe, expect, it } from "vitest";

import { joinLabels } from "./format";

describe("joinLabels", () => {
  it("丢掉空串 / null / undefined,中文用顿号连接", () => {
    expect(joinLabels(["张三", "", null, undefined, "李四"])).toBe("张三、李四");
    expect(joinLabels(["王小明"])).toBe("王小明");
  });

  it("全空、空数组、没给列表都返回占位 —", () => {
    expect(joinLabels(["", null, undefined])).toBe("—");
    expect(joinLabels([])).toBe("—");
    expect(joinLabels(undefined)).toBe("—");
    expect(joinLabels(null)).toBe("—");
  });

  it("分隔符按 locale 取:en / en-US 用逗号加空格,其余用顿号", () => {
    expect(joinLabels(["a", "b", "c"], { locale: "en" })).toBe("a, b, c");
    expect(joinLabels(["a", "b"], { locale: "en-US" })).toBe("a, b");
    expect(joinLabels(["a", "b"], { locale: "zh-CN" })).toBe("a、b");
  });

  it("显式 separator / empty 优先于 locale 默认;空串占位也生效", () => {
    expect(joinLabels(["a", "b"], { separator: " / ", locale: "en" })).toBe("a / b");
    expect(joinLabels([], { empty: "无" })).toBe("无");
    expect(joinLabels([null], { empty: "" })).toBe("");
  });
});
