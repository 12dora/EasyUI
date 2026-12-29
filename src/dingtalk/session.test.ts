// @vitest-environment happy-dom
/**
 * 用户风险:一次性 authCode 被重复消耗(计费)、令牌被拒后无限循环回免登页、
 * 探测网络抖动误清合法令牌。锁住会话机制的各分支;HTTP 与存储全在适配器里,这里用假适配器。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getAuthCode } from "./jsapi";
import {
  DingTalkSessionError,
  createDingTalkProbeCache,
  dingTalkH5EjectOptions,
  ensureDingTalkH5Session,
  peekDingTalkH5Session,
  resetDingTalkH5Session,
  type DingTalkH5AuthAdapter,
  type DingTalkH5Probe,
  type EnsureDingTalkH5SessionOptions,
} from "./session";

vi.mock("./jsapi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./jsapi")>()),
  getAuthCode: vi.fn(),
}));

const getAuthCodeMock = vi.mocked(getAuthCode);
const GUARD_KEY = "test-h5-relogin-at";
const inside: EnsureDingTalkH5SessionOptions = { isInDingTalk: () => true };

interface Fake {
  adapter: DingTalkH5AuthAdapter;
  setToken: (token: string | null) => void;
}

function fakeAdapter(overrides: Partial<DingTalkH5AuthAdapter> = {}): Fake {
  let token: string | null = null;
  const adapter: DingTalkH5AuthAdapter = {
    loadConfig: vi.fn(async () => ({ corpId: "corp-1", clientId: "client-1" })),
    exchangeCode: vi.fn(async () => ({ token: "t-issued", expiresAt: null })),
    persistToken: vi.fn((next: string) => {
      token = next;
    }),
    currentToken: vi.fn(() => token),
    clearToken: vi.fn(() => {
      token = null;
    }),
    ...overrides,
  };
  return { adapter, setToken: (next) => (token = next) };
}

/** 模拟隐私模式:sessionStorage 读写都抛错。 */
function breakStorage(): void {
  for (const method of ["getItem", "setItem"] as const) {
    vi.spyOn(window.sessionStorage, method).mockImplementation(() => {
      throw new Error("denied");
    });
  }
}

beforeEach(() => {
  resetDingTalkH5Session();
  window.sessionStorage.clear();
  getAuthCodeMock.mockReset();
  getAuthCodeMock.mockResolvedValue("auth-code");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1_000_000);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("ensureDingTalkH5Session:登录与探测", () => {
  it("钉钉外直接通过,不加载脚本也不碰适配器", async () => {
    const { adapter } = fakeAdapter();
    await expect(ensureDingTalkH5Session(adapter, { isInDingTalk: () => false })).resolves.toEqual({ ok: true });
    expect(getAuthCodeMock).not.toHaveBeenCalled();
    expect(adapter.loadConfig).not.toHaveBeenCalled();
    expect(adapter.currentToken).not.toHaveBeenCalled();
  });

  it("没有令牌:取配置 → 取码 → 换令牌 → 落盘", async () => {
    const { adapter } = fakeAdapter();
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: true });
    expect(getAuthCodeMock).toHaveBeenCalledWith("corp-1", { clientId: "client-1" });
    expect(adapter.exchangeCode).toHaveBeenCalledWith("auth-code");
    expect(adapter.persistToken).toHaveBeenCalledWith("t-issued", { token: "t-issued", expiresAt: null });
  });

  it("authCode 选项(脚本选项 / 超时)转给 getAuthCode", async () => {
    const { adapter } = fakeAdapter();
    const script = { src: "https://mirror.example.com/dd.js", integrity: "sha384-demo" };
    await ensureDingTalkH5Session(adapter, { ...inside, authCode: { script, authCodeTimeoutMs: 100 } });
    expect(getAuthCodeMock).toHaveBeenCalledWith("corp-1", {
      script,
      authCodeTimeoutMs: 100,
      clientId: "client-1",
    });
  });

  it("有令牌且没有 probeSession:视为有效,不再免登", async () => {
    const { adapter, setToken } = fakeAdapter();
    setToken("t-existing");
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: true });
    expect(adapter.loadConfig).not.toHaveBeenCalled();
  });

  it.each<DingTalkH5Probe>(["valid", "unknown"])("探测结果 %s:保留令牌,不免登", async (probe) => {
    const { adapter, setToken } = fakeAdapter({ probeSession: vi.fn(async () => probe) });
    setToken("t-existing");
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: true });
    expect(adapter.clearToken).not.toHaveBeenCalled();
    expect(adapter.loadConfig).not.toHaveBeenCalled();
  });

  it("探测自身抛错按 unknown 处理:保留令牌", async () => {
    const { adapter, setToken } = fakeAdapter({ probeSession: vi.fn(async () => Promise.reject(new Error("offline"))) });
    setToken("t-existing");
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: true });
    expect(adapter.clearToken).not.toHaveBeenCalled();
  });

  it("探测 unauthorized:清令牌并重新免登", async () => {
    const { adapter, setToken } = fakeAdapter({ probeSession: vi.fn(async () => "unauthorized" as const) });
    setToken("t-stale");
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: true });
    expect(adapter.clearToken).toHaveBeenCalledTimes(1);
    expect(adapter.persistToken).toHaveBeenCalledWith("t-issued", expect.anything());
  });
});

describe("ensureDingTalkH5Session:并发与失败", () => {
  it("并发共用一次登录;成功的结果保留到 reset", async () => {
    const { adapter } = fakeAdapter({ currentToken: vi.fn(() => null) });
    const [first, second] = await Promise.all([ensureDingTalkH5Session(adapter, inside), ensureDingTalkH5Session(adapter, inside)]);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(1);

    await ensureDingTalkH5Session(adapter, inside);
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(1);

    resetDingTalkH5Session();
    await ensureDingTalkH5Session(adapter, inside);
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(2);
  });

  it("失败返回 error 并清掉在途,重试会重新免登", async () => {
    const failure = new Error("exchange rejected");
    const exchangeCode = vi.fn<DingTalkH5AuthAdapter["exchangeCode"]>().mockRejectedValueOnce(failure).mockResolvedValue({ token: "t2", expiresAt: null });
    const { adapter } = fakeAdapter({ exchangeCode });
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: false, error: failure });
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: true });
    expect(exchangeCode).toHaveBeenCalledTimes(2);
  });

  it("JSAPI 阶段错误原样交给调用方", async () => {
    const { DingTalkAuthError } = await import("./jsapi");
    const failure = new DingTalkAuthError("ready_timeout");
    getAuthCodeMock.mockRejectedValueOnce(failure);
    const { adapter } = fakeAdapter();
    await expect(ensureDingTalkH5Session(adapter, inside)).resolves.toEqual({ ok: false, error: failure });
  });

  it("failureReuseMs:窗口内复用上次失败,不再请求新码;过期或 reset 后重试", async () => {
    const failure = new Error("exchange rejected");
    const exchangeCode = vi.fn<DingTalkH5AuthAdapter["exchangeCode"]>().mockRejectedValue(failure);
    const { adapter } = fakeAdapter({ exchangeCode });
    const options = { ...inside, failureReuseMs: 10_000 };
    await ensureDingTalkH5Session(adapter, options);
    vi.setSystemTime(1_005_000);
    await expect(ensureDingTalkH5Session(adapter, options)).resolves.toEqual({ ok: false, error: failure });
    expect(exchangeCode).toHaveBeenCalledTimes(1);

    resetDingTalkH5Session();
    await ensureDingTalkH5Session(adapter, options);
    expect(exchangeCode).toHaveBeenCalledTimes(2);

    vi.setSystemTime(1_020_000);
    await ensureDingTalkH5Session(adapter, options);
    expect(exchangeCode).toHaveBeenCalledTimes(3);
  });

  it("failureReuseMs 缺省关闭:连续失败每次都重新免登", async () => {
    const exchangeCode = vi.fn<DingTalkH5AuthAdapter["exchangeCode"]>().mockRejectedValue(new Error("no"));
    const { adapter } = fakeAdapter({ exchangeCode });
    await ensureDingTalkH5Session(adapter, inside);
    await ensureDingTalkH5Session(adapter, inside);
    expect(exchangeCode).toHaveBeenCalledTimes(2);
  });
});

describe("ensureDingTalkH5Session:reloginGuardMs", () => {
  const guarded: EnsureDingTalkH5SessionOptions = { ...inside, reloginGuardMs: 30_000, reloginStorageKey: GUARD_KEY };

  it("落盘后窗口内再免登 → DingTalkSessionError(relogin_guard),窗口过后放行", async () => {
    const { adapter } = fakeAdapter();
    await ensureDingTalkH5Session(adapter, guarded);
    expect(window.sessionStorage.getItem(GUARD_KEY)).toBe("1000000");

    // 令牌被服务端拒绝:宿主 reset + 清令牌后再次进入
    resetDingTalkH5Session();
    (adapter.clearToken as () => void)();
    vi.setSystemTime(1_010_000);
    const result = await ensureDingTalkH5Session(adapter, guarded);
    expect(result.ok).toBe(false);
    const error = (result as { error: unknown }).error;
    expect(error).toBeInstanceOf(DingTalkSessionError);
    expect((error as DingTalkSessionError).code).toBe("relogin_guard");
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(1);

    resetDingTalkH5Session();
    vi.setSystemTime(1_031_000);
    await expect(ensureDingTalkH5Session(adapter, guarded)).resolves.toEqual({ ok: true });
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(2);
  });

  it("失败的登录不记防循环时间戳", async () => {
    const exchangeCode = vi.fn<DingTalkH5AuthAdapter["exchangeCode"]>().mockRejectedValueOnce(new Error("no")).mockResolvedValue({ token: "t", expiresAt: null });
    const { adapter } = fakeAdapter({ exchangeCode });
    await ensureDingTalkH5Session(adapter, guarded);
    expect(window.sessionStorage.getItem(GUARD_KEY)).toBeNull();
    await expect(ensureDingTalkH5Session(adapter, guarded)).resolves.toEqual({ ok: true });
  });

  it("sessionStorage 不可用:登录照常完成,防循环退回内存记录", async () => {
    breakStorage();
    // 内存兜底按键名保留到页面卸载,这里用独有的键,避免串到别的用例。
    const memoryGuarded: EnsureDingTalkH5SessionOptions = { ...guarded, reloginStorageKey: `${GUARD_KEY}-memory-ensure` };
    const { adapter } = fakeAdapter();
    await expect(ensureDingTalkH5Session(adapter, memoryGuarded)).resolves.toEqual({ ok: true });

    resetDingTalkH5Session();
    (adapter.clearToken as () => void)();
    const result = await ensureDingTalkH5Session(adapter, memoryGuarded);
    expect((result as { error: unknown }).error).toBeInstanceOf(DingTalkSessionError);
  });
});


describe("createDingTalkProbeCache", () => {
  it("一次性:取走即清空", () => {
    const cache = createDingTalkProbeCache<{ id: string }>();
    cache.put({ id: "u1" }, "t1");
    expect(cache.take("t1")).toEqual({ id: "u1" });
    expect(cache.take("t1")).toBeNull();
  });

  it("令牌对不上 → null(且已被取走);没有令牌 → null", () => {
    const cache = createDingTalkProbeCache<string>();
    cache.put("me", "t1");
    expect(cache.take("t2")).toBeNull();
    expect(cache.take("t1")).toBeNull();
    cache.put("me", "t1");
    expect(cache.take(null)).toBeNull();
  });

  it("默认 30s 过期,ttlMs 可调", () => {
    const cache = createDingTalkProbeCache<string>();
    cache.put("me", "t1");
    vi.setSystemTime(1_030_000);
    expect(cache.take("t1")).toBe("me");
    cache.put("me", "t1");
    vi.setSystemTime(1_060_001);
    expect(cache.take("t1")).toBeNull();

    const short = createDingTalkProbeCache<string>({ ttlMs: 1000 });
    short.put("me", "t1");
    vi.setSystemTime(1_062_000);
    expect(short.take("t1")).toBeNull();
  });
});

describe("dingTalkH5EjectOptions", () => {
  const h5LoginHref = (next: string) => `/h5-login?next=${next}`;
  const accountLoginHref = (next: string) => `/login?next=${next}`;
  const config = { h5LoginHref, accountLoginHref, storageKey: GUARD_KEY, isInDingTalk: () => true };

  it("钉钉外一律账号登录,不碰存储", () => {
    const { loginHref } = dingTalkH5EjectOptions({ ...config, isInDingTalk: () => false });
    expect(loginHref("/orders")).toBe("/login?next=/orders");
    expect(window.sessionStorage.getItem(GUARD_KEY)).toBeNull();
  });

  it("钉钉内:第一次回免登页,窗口内再次被踢改去账号登录,窗口过后恢复", () => {
    const { loginHref } = dingTalkH5EjectOptions(config);
    expect(loginHref("/orders")).toBe("/h5-login?next=/orders");
    vi.setSystemTime(1_010_000);
    expect(loginHref("/orders")).toBe("/login?next=/orders");
    vi.setSystemTime(1_031_000);
    expect(loginHref("/orders")).toBe("/h5-login?next=/orders");
  });

  it("reloginGuardMs 可调", () => {
    const { loginHref } = dingTalkH5EjectOptions({ ...config, reloginGuardMs: 1000 });
    loginHref("/a");
    vi.setSystemTime(1_002_000);
    expect(loginHref("/a")).toBe("/h5-login?next=/a");
  });

  it("onEject 缺省 resetDingTalkH5Session:之后会重新免登", async () => {
    const { adapter } = fakeAdapter({ currentToken: vi.fn(() => null) });
    await ensureDingTalkH5Session(adapter, inside);
    dingTalkH5EjectOptions(config).onEject();
    await ensureDingTalkH5Session(adapter, inside);
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(2);
  });

  it.each([true, false])("自定义 onEject 追加在 reset 之后,不替换(钉钉内=%s)", async (inDingTalk) => {
    const { adapter } = fakeAdapter({ currentToken: vi.fn(() => null) });
    await ensureDingTalkH5Session(adapter, inside);
    const onEject = vi.fn();
    dingTalkH5EjectOptions({ ...config, isInDingTalk: () => inDingTalk, onEject }).onEject();
    expect(onEject).toHaveBeenCalledTimes(1);
    await ensureDingTalkH5Session(adapter, inside);
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(2);
  });

  it("存储不可用时不抛错,防循环退回内存记录:窗口内第二次改去账号登录", () => {
    breakStorage();
    const { loginHref } = dingTalkH5EjectOptions({ ...config, storageKey: `${GUARD_KEY}-memory-eject` });
    expect(loginHref("/a")).toBe("/h5-login?next=/a");
    expect(loginHref("/a")).toBe("/login?next=/a");
    vi.setSystemTime(1_031_000);
    expect(loginHref("/a")).toBe("/h5-login?next=/a");
  });
});

describe("peekDingTalkH5Session", () => {
  it("没有成功结果(未调用 / 进行中 / 失败 / 钉钉外)返回 null", async () => {
    expect(peekDingTalkH5Session()).toBeNull();
    const { adapter } = fakeAdapter();
    const pending = ensureDingTalkH5Session(adapter, inside);
    expect(peekDingTalkH5Session()).toBeNull();
    await pending;
    resetDingTalkH5Session();

    const failing = fakeAdapter({ exchangeCode: vi.fn(async () => Promise.reject(new Error("no"))) });
    await ensureDingTalkH5Session(failing.adapter, inside);
    expect(peekDingTalkH5Session()).toBeNull();

    await ensureDingTalkH5Session(adapter, { isInDingTalk: () => false });
    expect(peekDingTalkH5Session()).toBeNull();
  });

  it("登录成功后同步返回 { ok: true },reset 后回到 null", async () => {
    const { adapter } = fakeAdapter();
    await ensureDingTalkH5Session(adapter, inside);
    expect(peekDingTalkH5Session()).toEqual({ ok: true });
    resetDingTalkH5Session();
    expect(peekDingTalkH5Session()).toBeNull();
  });

  it("登录进行中被 reset:迟到的成功不再算作已持有", async () => {
    const { adapter } = fakeAdapter();
    const pending = ensureDingTalkH5Session(adapter, inside);
    resetDingTalkH5Session();
    await pending;
    expect(peekDingTalkH5Session()).toBeNull();
  });
});
