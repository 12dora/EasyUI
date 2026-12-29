/**
 * 用户风险:Safari / iOS WebView 里输入法上屏的回车(`isComposing=false`、`keyCode=229`)被当成提交或快捷键。
 */
import { describe, expect, it } from "vitest";

import { isImeKeyEvent } from "./ime";

describe("isImeKeyEvent", () => {
  it.each([
    ["原生:组字中", { isComposing: true, keyCode: 13 }, true],
    ["原生:Safari 补发的 229", { isComposing: false, keyCode: 229 }, true],
    ["原生:普通回车", { isComposing: false, keyCode: 13 }, false],
    ["React:组字中", { keyCode: 13, nativeEvent: { isComposing: true, keyCode: 13 } }, true],
    ["React:229 只在合成事件上", { keyCode: 229, nativeEvent: { isComposing: false } }, true],
    ["React:普通回车", { keyCode: 13, nativeEvent: { isComposing: false, keyCode: 13 } }, false],
  ])("%s", (_, event, expected) => {
    expect(isImeKeyEvent(event)).toBe(expected);
  });
});
