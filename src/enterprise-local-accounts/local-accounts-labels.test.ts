import { describe, expect, it } from "vitest";
import { defaultLabelsOf } from "../label-locale";
import { createEnterpriseLabelCatalog } from "../enterprise/label-catalog";
import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./local-accounts-labels";

const brand = { appName: "测试", appDescription: "测试" };

describe("LOCAL_ACCOUNTS_LABEL_CATALOG", () => {
  it("两种语言键一致且文案非空", () => {
    const zh = LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"];
    const en = LOCAL_ACCOUNTS_LABEL_CATALOG.en;
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    expect(Object.keys(en.permissionGroupLabels ?? {}).sort()).toEqual(Object.keys(zh.permissionGroupLabels ?? {}).sort());
    for (const value of [...Object.values(zh), ...Object.values(en)]) {
      if (typeof value === "string") expect(value.trim()).not.toBe("");
    }
  });

  it("按语言取默认文案, 计数函数两种语言都可用", () => {
    expect(defaultLabelsOf(LOCAL_ACCOUNTS_LABEL_CATALOG, "en-US").title).toBe("Local accounts");
    expect(defaultLabelsOf(LOCAL_ACCOUNTS_LABEL_CATALOG).title).toBe("本地账户");
    expect(LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"].permissionCount(3)).toBe("3");
    expect(LOCAL_ACCOUNTS_LABEL_CATALOG.en.permissionCount(3)).toBe("3");
  });

  it("只带通用权限分组", () => {
    expect(Object.keys(LOCAL_ACCOUNTS_LABEL_CATALOG.en.permissionGroupLabels ?? {}).sort()).toEqual(
      ["accounts", "auth", "authz", "identity", "notification", "ops", "other", "settings", "system"],
    );
  });
});

describe("enterprise catalog identity", () => {
  it("身份文案自带角色组分隔符", () => {
    expect(createEnterpriseLabelCatalog("zh-CN", brand).identity.separator).toBe("、");
    expect(createEnterpriseLabelCatalog("en", brand).identity.separator).toBe(", ");
  });
});
