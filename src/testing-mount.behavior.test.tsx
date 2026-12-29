// @vitest-environment happy-dom
/**
 * 用户风险:宿主改用公共的 `mount` / `flush` 后,容器残留污染下一个用例、wrapper 在重渲染时丢失、
 * `flush` 在假时钟下挂住或没排空更新,都会让用例假通过或随机失败。
 */
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cleanup, flush, mount } from "./testing";
import { settle } from "./enterprise/behavior-test-utils";

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await cleanup().catch(() => undefined);
});

function Label({ text }: { text: string }) {
  return <span data-test-id="label">{text}</span>;
}

function Late() {
  const [text, setText] = useState("early");
  useEffect(() => {
    void Promise.resolve().then(() => setText("late"));
  }, []);
  return <Label text={text} />;
}

describe("mount", () => {
  it("容器挂在 body 下,unmount 后移除且可重复调用", async () => {
    const view = await mount(<Label text="a" />);
    expect(document.body.contains(view.host)).toBe(true);
    expect(view.host.textContent).toBe("a");
    await view.unmount();
    expect(document.body.contains(view.host)).toBe(false);
    await expect(view.unmount()).resolves.toBeUndefined();
  });

  it("rerender 换节点,wrapper 对首次渲染与重渲染都生效", async () => {
    const Wrapper = ({ children }: { children: ReactNode }) => <section data-test-id="wrap">{children}</section>;
    const view = await mount(<Label text="a" />, { wrapper: Wrapper });
    await view.rerender(<Label text="b" />);
    expect(view.host.querySelector("[data-test-id='wrap'] [data-test-id='label']")?.textContent).toBe("b");
  });

  it("缺省不设 IS_REACT_ACT_ENVIRONMENT 时由 mount 打开", async () => {
    const scope = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const saved = scope.IS_REACT_ACT_ENVIRONMENT;
    try {
      delete scope.IS_REACT_ACT_ENVIRONMENT;
      await mount(<Label text="a" />);
      expect(scope.IS_REACT_ACT_ENVIRONMENT).toBe(true);
    } finally {
      scope.IS_REACT_ACT_ENVIRONMENT = saved;
    }
  });

  it("显式设为 false 时 mount 不覆盖", async () => {
    const scope = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const saved = scope.IS_REACT_ACT_ENVIRONMENT;
    try {
      scope.IS_REACT_ACT_ENVIRONMENT = false;
      vi.spyOn(console, "error").mockImplementation(() => undefined); // React 对非 act 环境的告警
      await mount(<Label text="a" />);
      expect(scope.IS_REACT_ACT_ENVIRONMENT).toBe(false);
    } finally {
      scope.IS_REACT_ACT_ENVIRONMENT = saved;
    }
  });

  it("首次渲染抛错:清掉容器与登记并原样抛出", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const before = document.body.children.length;
    await expect(mount(<Boom />)).rejects.toThrow("render boom");
    expect(document.body.children.length).toBe(before);
    await expect(cleanup()).resolves.toBeUndefined(); // 没有残留登记可清
  });
});

function Boom(): never {
  throw new Error("render boom");
}

/** 卸载时 effect 清理函数抛错的组件。 */
function BoomOnUnmount({ message }: { message: string }) {
  useEffect(
    () => () => {
      throw new Error(message);
    },
    [message],
  );
  return <Label text={message} />;
}

describe("unmount / cleanup 的错误隔离", () => {
  it("unmount 抛错时容器仍被移除", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const view = await mount(<BoomOnUnmount message="x" />);
    await view.unmount().catch(() => undefined);
    expect(document.body.contains(view.host)).toBe(false);
  });

  it("cleanup 把每个视图都清完,再抛第一个错误", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const first = await mount(<BoomOnUnmount message="first" />);
    const plain = await mount(<Label text="plain" />);
    const third = await mount(<Label text="third" />);
    await expect(cleanup()).rejects.toThrow("first");
    for (const view of [first, plain, third]) expect(document.body.contains(view.host)).toBe(false);
  });

  it("多个视图卸载失败时抛 AggregateError", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await mount(<BoomOnUnmount message="a" />);
    await mount(<BoomOnUnmount message="b" />);
    const error = await cleanup().then(() => null, (caught: unknown) => caught);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors).toHaveLength(2);
  });
});

describe("cleanup", () => {
  it("卸载并移除所有还挂着的视图", async () => {
    const first = await mount(<Label text="1" />);
    const second = await mount(<Label text="2" />);
    await cleanup();
    expect(document.body.contains(first.host) || document.body.contains(second.host)).toBe(false);
  });
});

describe("flush", () => {
  it("排空微任务里排的更新,不等真实定时器", async () => {
    const view = await mount(<Late />);
    await flush();
    expect(view.host.textContent).toBe("late");
  });

  it("turns 指定轮数", async () => {
    const view = await mount(<Label text="a" />);
    await flush(3);
    expect(view.host.textContent).toBe("a");
  });

  it("假时钟下不挂住", async () => {
    vi.useFakeTimers();
    const view = await mount(<Late />);
    await flush(2);
    expect(view.host.textContent).toBe("late");
  });
});

describe("settle(旧用例保留)", () => {
  it("仍然真实等待给定毫秒", async () => {
    const start = Date.now();
    await settle(20);
    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });
});
