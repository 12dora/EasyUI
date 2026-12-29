import { afterEach, describe, expect, it } from "vitest";

import { toast, toastBus } from "../toast";
import { errorMessageOf, toastError, type ErrorCopy } from "./error-message";

afterEach(() => toast.clear());

const COPY: ErrorCopy = {
  fallback: "操作失败,请稍后重试",
  known: { LINE_CONFLICT: "明细行冲突" },
  status: { 401: "登录已过期", 403: "无权限", 404: "记录不存在", 500: "服务异常" },
  network: "网络连接失败",
  timeout: "请求超时",
};

const http = (status: number, extra: Record<string, unknown> = {}) => ({ status, ...extra });

describe("errorMessageOf — 4xx that carries problems", () => {
  const body = (message: string, problems: unknown[]) => ({ detail: { code: "VALIDATION_ERROR", message, field: "a", problems } });
  const problems = [
    { field: "a", label: "产品属性", type: "missing", message: "请填写「产品属性」" },
    { field: "b", label: "客户类型", type: "missing", message: "请填写「客户类型」" },
  ];
  const bare = [{ field: "a", label: "产品属性", type: "missing" }];
  const withStatus422: ErrorCopy = { ...COPY, status: { ...COPY.status, 422: "填写内容有误" } };

  it("a generic server message is replaced by the first problem's sentence, or one composed from label + type", () => {
    expect(errorMessageOf(http(422, body("参数不正确", problems)), COPY)).toBe("请填写「产品属性」");
    expect(errorMessageOf(http(400, body("操作失败", bare)), COPY)).toBe("请填写「产品属性」");
    expect(errorMessageOf(http(403, body("请求失败", bare)), COPY)).toBe("请填写「产品属性」");
    expect(errorMessageOf(http(400, body("参数错误", bare)), COPY)).toBe("请填写「产品属性」");
    expect(errorMessageOf(http(400, body("请求参数不正确", bare)), COPY)).toBe("请填写「产品属性」");
  });

  it("the server sentence (EasyFrame envelope) beats a host status[422] copy; known[code] still wins", () => {
    expect(errorMessageOf(http(422, body("请填写「产品属性」", problems)), withStatus422)).toBe("请填写「产品属性」");
    expect(errorMessageOf(http(422, body("参数不正确", problems)), withStatus422)).toBe("请填写「产品属性」");
    expect(errorMessageOf(http(409, { code: "LINE_CONFLICT", detail: body("参数不正确", problems).detail }), COPY)).toBe("明细行冲突");
  });

  it("without problems the status copy still beats the server message", () => {
    expect(errorMessageOf(http(403, { detail: { message: "两次密码不一致" } }), COPY)).toBe("无权限");
  });

  it("falls through to status / fallback when no problem is usable, and follows serverMessage", () => {
    const keyOnly = http(422, { detail: { message: "参数不正确", field: "amount", problems: [{ field: "amount", type: "missing" }] } });
    expect(errorMessageOf(keyOnly, COPY)).toBe(COPY.fallback);
    expect(errorMessageOf(http(403, { detail: { message: "参数不正确", field: "amount" } }), COPY)).toBe("无权限");
    const labelled = http(422, { detail: { message: "参数不正确", problems: [{ label: "金额", type: "missing" }] } });
    expect(errorMessageOf(labelled, { ...COPY, serverMessage: "never" })).toBe(COPY.fallback);
    expect(errorMessageOf({ ...labelled, status: 500 }, COPY)).toBe("服务异常");
  });

  it("composes the EasyAuth envelope in toastError", () => {
    const err = http(400, { error: { code: "invalid_request", message: "请求参数无效。", details: { problems: [{ label: "名称", type: "missing" }] } } });
    toastError(err, COPY);
    expect(toastBus.getSnapshot().some((t) => t.message === "请填写「名称」")).toBe(true);
  });

  it("a read hook returning problems: null cannot make errorMessageOf throw", () => {
    const copy: ErrorCopy = { ...COPY, read: () => ({ problems: null as never }) };
    expect(errorMessageOf(http(422, body("参数不正确", problems)), copy)).toBe("请填写「产品属性」");
  });
});
