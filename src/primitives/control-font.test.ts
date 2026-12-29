/**
 * 用户风险:地址框显示态叠层比输入框大一号、聚焦时文字跳一下。叠层取 `CONTROL_FONT_CLASS`,
 * 这里锁定它与输入框的尺寸档类(`CONTROL_SIZE_CLASS[size].field`)里的字号类逐字相同,改一边忘了另一边就红。
 */
import { describe, expect, it } from "vitest";

import { CONTROL_SIZE_CLASS } from "../control-tokens";
import { CONTROL_FONT_CLASS } from "./control-font";

const TEXT_CLASS = /^(?:[a-z-]+:)*text-(?:micro|caption|body|body-plus|label|prose)$/;

describe("CONTROL_FONT_CLASS", () => {
  it("每档的字号类 = 单行字段类里的全部字号类(含 pointer-coarse 变体),不多不少", () => {
    for (const size of Object.keys(CONTROL_SIZE_CLASS) as Array<keyof typeof CONTROL_SIZE_CLASS>) {
      const field = CONTROL_SIZE_CLASS[size].field.split(/\s+/).filter((token) => TEXT_CLASS.test(token));
      expect(CONTROL_FONT_CLASS[size].split(/\s+/)).toEqual(field);
    }
  });
});
