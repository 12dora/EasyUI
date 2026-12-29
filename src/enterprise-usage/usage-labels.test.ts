/** User risk: 英文界面漏译某个文案、星期 / 终端名缺项导致热力格行名或终端图例空白。 */
import { describe, expect, it } from "vitest";
import { defaultLabelsOf } from "../label-locale";
import { ENTERPRISE_USAGE_LABEL_CATALOG } from "./usage-labels";

describe("ENTERPRISE_USAGE_LABEL_CATALOG", () => {
  it("两种语言键一致", () => {
    const zh = ENTERPRISE_USAGE_LABEL_CATALOG["zh-CN"];
    const en = ENTERPRISE_USAGE_LABEL_CATALOG.en;
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    expect(Object.keys(en.clientNames).sort()).toEqual(Object.keys(zh.clientNames).sort());
  });

  it("星期七项、终端四种", () => {
    for (const locale of ["zh-CN", "en"] as const) {
      expect(ENTERPRISE_USAGE_LABEL_CATALOG[locale].weekdays).toHaveLength(7);
      expect(Object.keys(ENTERPRISE_USAGE_LABEL_CATALOG[locale].clientNames).sort()).toEqual(["browser", "dingtalk", "feishu", "wechat"]);
    }
  });

  it("按语言取默认文案,带参文案两种语言都可用", () => {
    expect(defaultLabelsOf(ENTERPRISE_USAGE_LABEL_CATALOG).title).toBe("运营数据");
    expect(defaultLabelsOf(ENTERPRISE_USAGE_LABEL_CATALOG, "en-US").title).toBe("Usage");
    expect(ENTERPRISE_USAGE_LABEL_CATALOG["zh-CN"].versus(30)).toBe("较前 30 天");
    expect(ENTERPRISE_USAGE_LABEL_CATALOG["zh-CN"].rangeOption(7)).toBe("近 7 天");
    expect(ENTERPRISE_USAGE_LABEL_CATALOG["zh-CN"].heatValue("2.5 小时", "6")).toBe("2.5 小时 · 6 人");
    expect(ENTERPRISE_USAGE_LABEL_CATALOG.en.versus(7)).toBe("vs previous 7 days");
    expect(ENTERPRISE_USAGE_LABEL_CATALOG.en.versus(1)).toBe("vs previous day");
  });
});
