import { describe, expect, it } from "vitest";

import { describeErrorProblem, isFrameworkCopy, readErrorInfo } from "./error-info";

describe("readErrorInfo — host Chinese filler", () => {
  const genericChinese = [
    "参数不正确",
    "操作失败",
    "请求失败",
    "请求失败，请稍后再试",
    "请求未完成",
    "填写内容有误，请检查后重试",
    "请求参数无效。",
    "参数无效。",
    "参数错误",
    "请求参数不正确",
  ];

  it.each(genericChinese)("treats the host's Chinese filler %j as framework copy", (text) => {
    expect(isFrameworkCopy(text)).toBe(true);
    expect(readErrorInfo({ status: 400, detail: { code: "BAD", message: text } }).message).toBeNull();
  });

  it("does not swallow specific Chinese copy that merely starts with a generic phrase", () => {
    expect(isFrameworkCopy("操作失败：库存不足")).toBe(false);
    expect(isFrameworkCopy("参数不正确：金额必须大于 0")).toBe(false);
  });
});

describe("readErrorInfo — problems", () => {
  it("reads the FastAPI host envelope { detail: { code, message, field, problems } }", () => {
    const info = readErrorInfo({
      status: 422,
      detail: {
        code: "VALIDATION_ERROR",
        message: "参数不正确",
        field: "product_attribute",
        problems: [{ field: "product_attribute", label: "产品属性", type: "missing", message: "请填写「产品属性」" }],
      },
    });
    expect(info).toMatchObject({ status: 422, code: "VALIDATION_ERROR", message: null, field: "product_attribute" });
    expect(info.problems).toEqual([
      { field: "product_attribute", label: "产品属性", type: "missing", message: "请填写「产品属性」" },
    ]);
  });

  it("reads the EasyAuth envelope { error: { code, message, details: { field, problems } } }", () => {
    const info = readErrorInfo({
      response: {
        status: 400,
        data: {
          error: {
            code: "invalid_request",
            message: "请求参数无效。",
            details: { field: "name", problems: [{ field: "name", label: "名称", type: "string_too_long" }] },
          },
        },
      },
    });
    expect(info).toMatchObject({ code: "invalid_request", message: null, field: "name" });
    expect(info.problems).toEqual([{ field: "name", label: "名称", type: "string_too_long", message: null }]);
  });

  it("drops framework English from a problem message and skips malformed items", () => {
    const info = readErrorInfo({
      status: 422,
      detail: { problems: ["x", null, { loc: ["body", "age"], msg: "Field required", type: "missing", label: "年龄" }, {}] },
    });
    expect(info.problems).toEqual([{ field: "age", label: "年龄", type: "missing", message: null }]);
  });

  it("is empty when the body has no problems", () => {
    expect(readErrorInfo({ status: 400, detail: "金额必须大于 0" }).problems).toEqual([]);
  });
});

describe("describeErrorProblem", () => {
  const base = { field: "x", label: "金额", type: null, message: null };

  it("prefers the server sentence", () => {
    expect(describeErrorProblem({ ...base, type: "missing", message: "请填写金额" })).toBe("请填写金额");
  });

  it.each([
    ["missing", "请填写「金额」"],
    ["string_too_short", "「金额」未达到最少要求"],
    ["too_short", "「金额」未达到最少要求"],
    ["string_too_long", "「金额」不能超过规定长度"],
    ["too_long", "「金额」不能超过规定数量"],
    ["extra_forbidden", "不支持字段「金额」"],
    ["int_parsing", "「金额」须为数字"],
    ["date_parsing", "「金额」须为日期"],
    ["literal_error", "请选择有效的「金额」"],
    ["url_parsing", "「金额」格式不正确"],
    ["greater_than", "「金额」填写不正确"],
    ["constructor", "「金额」填写不正确"],
    [null, "「金额」填写不正确"],
  ])("composes label + sentence for type %s", (type, text) => {
    expect(describeErrorProblem({ ...base, type })).toBe(text);
  });

  it("returns null without a label or sentence (never shows the English field key)", () => {
    expect(describeErrorProblem({ field: "amount", label: null, type: "missing", message: null })).toBeNull();
  });
});
