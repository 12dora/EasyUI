// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useOptimisticList, type OptimisticList } from "./use-optimistic-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  read: boolean;
}

const getId = (row: Row) => row.id;
const ROWS: readonly Row[] = [
  { id: "a", read: false },
  { id: "b", read: false },
  { id: "c", read: false },
];

interface Deferred {
  promise: Promise<void>;
  resolve(): void;
  reject(error: unknown): void;
}

function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let view: MountedView | null = null;
let api: OptimisticList<Row>;

function Probe({ source }: { source: readonly Row[] }) {
  api = useOptimisticList(source, getId);
  return (
    <ul data-test-id="list" data-pending={[...api.pending].join(",")}>
      {api.items.map((row) => (
        <li key={row.id}>{`${row.id}:${row.read ? "read" : "unread"}`}</li>
      ))}
    </ul>
  );
}

function text(): string {
  return [...(view?.host.querySelectorAll("li") ?? [])].map((li) => li.textContent).join(" ");
}

function pendingAttr(): string {
  return view?.host.querySelector("[data-test-id='list']")?.getAttribute("data-pending") ?? "";
}

// 用对象包一层:async 函数会「收养」返回的 thenable,直接返回操作的 Promise 会等到 commit 落定而死锁。
async function call(fn: () => Promise<void>): Promise<{ done: Promise<void> }> {
  let done!: Promise<void>;
  await act(async () => {
    done = fn();
  });
  return { done };
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const markRead = (row: Row): Row => ({ ...row, read: true });

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("useOptimisticList hide and rollback", () => {
  it("returns the source array untouched when nothing is in flight", async () => {
    view = await mount(<Probe source={ROWS} />);
    expect(api.items).toBe(ROWS);
    expect(text()).toBe("a:unread b:unread c:unread");
    expect(api.pending.size).toBe(0);
  });

  it("hides immediately and keeps the row hidden after the commit resolves", async () => {
    view = await mount(<Probe source={ROWS} />);
    const d = deferred();
    const { done } = await call(() => api.hide("b", () => d.promise));
    expect(text()).toBe("a:unread c:unread");
    expect(pendingAttr()).toBe("b");
    d.resolve();
    await act(async () => done);
    expect(text()).toBe("a:unread c:unread");
    expect(pendingAttr()).toBe("");
  });

  it("rolls back exactly to the previous list and calls onError when the commit rejects", async () => {
    view = await mount(<Probe source={ROWS} />);
    const d = deferred();
    const onError = vi.fn();
    const { done } = await call(() => api.hide("b", () => d.promise, { onError }));
    expect(text()).toBe("a:unread c:unread");
    const failure = new Error("boom");
    d.reject(failure);
    await act(async () => done);
    expect(api.items).toBe(ROWS);
    expect(text()).toBe("a:unread b:unread c:unread");
    expect(onError).toHaveBeenCalledWith(failure);
    expect(pendingAttr()).toBe("");
  });

  it("treats a synchronously throwing commit as a rejection", async () => {
    view = await mount(<Probe source={ROWS} />);
    const onError = vi.fn();
    const { done } = await call(() =>
      api.hide(
        "a",
        () => {
          throw new Error("sync");
        },
        { onError },
      ),
    );
    await act(async () => done);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(api.items).toBe(ROWS);
  });

});

describe("useOptimisticList patch and concurrency", () => {
  it("patches a row optimistically and restores it on failure", async () => {
    view = await mount(<Probe source={ROWS} />);
    const d = deferred();
    const { done } = await call(() => api.patch("a", markRead, () => d.promise));
    expect(text()).toBe("a:read b:unread c:unread");
    d.reject(new Error("no"));
    await act(async () => done);
    expect(text()).toBe("a:unread b:unread c:unread");
  });

  it("keeps operations on different ids independent", async () => {
    view = await mount(<Probe source={ROWS} />);
    const da = deferred();
    const db = deferred();
    const { done: doneA } = await call(() => api.hide("a", () => da.promise));
    const { done: doneB } = await call(() => api.patch("b", markRead, () => db.promise));
    expect(text()).toBe("b:read c:unread");
    expect(pendingAttr()).toBe("a,b");
    da.reject(new Error("a failed"));
    await act(async () => doneA);
    expect(text()).toBe("a:unread b:read c:unread");
    db.resolve();
    await act(async () => doneB);
    expect(text()).toBe("a:unread b:read c:unread");
  });

  it("chains a second operation on the same id behind the first commit", async () => {
    view = await mount(<Probe source={ROWS} />);
    const first = deferred();
    const secondCommit = vi.fn(() => Promise.resolve());
    const { done: doneFirst } = await call(() => api.patch("a", markRead, () => first.promise));
    const { done: doneSecond } = await call(() => api.hide("a", secondCommit));
    expect(text()).toBe("b:unread c:unread");
    expect(secondCommit).not.toHaveBeenCalled();
    first.resolve();
    await act(async () => {
      await doneFirst;
      await doneSecond;
    });
    expect(secondCommit).toHaveBeenCalledTimes(1);
    expect(text()).toBe("b:unread c:unread");
  });

  it("still sends the queued commit when the earlier one failed, rolling back only the failed change", async () => {
    view = await mount(<Probe source={ROWS} />);
    const first = deferred();
    const secondCommit = vi.fn(() => Promise.resolve());
    const { done: doneFirst } = await call(() => api.hide("a", () => first.promise));
    const { done: doneSecond } = await call(() => api.patch("a", markRead, secondCommit));
    // 先前的 hide 仍在生效,后到的 patch 不能把它「取消隐藏」。
    expect(text()).toBe("b:unread c:unread");
    first.reject(new Error("first failed"));
    await act(async () => {
      await doneFirst;
      await doneSecond;
    });
    expect(secondCommit).toHaveBeenCalledTimes(1);
    expect(text()).toBe("a:read b:unread c:unread");
  });

});

describe("useOptimisticList source changes", () => {
  it("drops confirmed changes when the source is replaced", async () => {
    view = await mount(<Probe source={ROWS} />);
    const { done } = await call(() => api.hide("b", () => Promise.resolve()));
    await act(async () => done);
    expect(text()).toBe("a:unread c:unread");
    const next: readonly Row[] = [ROWS[0], { id: "b", read: true }, ROWS[2]];
    await view.rerender(<Probe source={next} />);
    expect(text()).toBe("a:unread b:read c:unread");
  });

  it("keeps pending changes applied to a replaced source", async () => {
    view = await mount(<Probe source={ROWS} />);
    const d = deferred();
    const { done } = await call(() => api.hide("b", () => d.promise));
    const next: readonly Row[] = [...ROWS, { id: "d", read: false }];
    await view.rerender(<Probe source={next} />);
    expect(text()).toBe("a:unread c:unread d:unread");
    d.reject(new Error("fail"));
    await act(async () => done);
    expect(text()).toBe("a:unread b:unread c:unread d:unread");
  });

  it("keeps a confirmed change when a refetch landed during the commit, and retires it on the next source", async () => {
    view = await mount(<Probe source={ROWS} />);
    const d = deferred();
    const { done } = await call(() => api.hide("b", () => d.promise));
    const refetched: readonly Row[] = [...ROWS];
    await view.rerender(<Probe source={refetched} />);
    expect(text()).toBe("a:unread c:unread");
    d.resolve();
    await act(async () => done);
    expect(text()).toBe("a:unread c:unread");
    expect(pendingAttr()).toBe("");
    const next: readonly Row[] = [ROWS[0], { id: "b", read: true }, ROWS[2]];
    await view.rerender(<Probe source={next} />);
    expect(text()).toBe("a:unread b:read c:unread");
  });

  it("ignores operations on ids that are not in the list", async () => {
    view = await mount(<Probe source={ROWS} />);
    const { done } = await call(() => api.hide("zzz", () => Promise.resolve()));
    await act(async () => done);
    await flush();
    expect(text()).toBe("a:unread b:unread c:unread");
  });
});

describe("useOptimisticList robustness", () => {
  it("resolves the returned promise and keeps chaining when onError throws", async () => {
    view = await mount(<Probe source={ROWS} />);
    const first = deferred();
    const secondCommit = vi.fn(() => Promise.resolve());
    const { done: doneFirst } = await call(() =>
      api.hide("a", () => first.promise, {
        onError() {
          throw new Error("handler broke");
        },
      }),
    );
    const { done: doneSecond } = await call(() => api.patch("a", markRead, secondCommit));
    first.reject(new Error("commit failed"));
    await act(async () => {
      await expect(doneFirst).resolves.toBeUndefined();
      await expect(doneSecond).resolves.toBeUndefined();
    });
    expect(secondCommit).toHaveBeenCalledTimes(1);
    expect(text()).toBe("a:read b:unread c:unread");
  });

  it("stamps a confirmed change with the new source when the commit lands before passive effects flush", async () => {
    const env = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean };
    const d = deferred();
    const next: readonly Row[] = [...ROWS];
    // 在 layout effect(提交阶段)里放行 commit:其 microtask 会先于下一个宏任务里的 passive effect 执行。
    function GapProbe({ source }: { source: readonly Row[] }) {
      api = useOptimisticList(source, getId);
      useLayoutEffect(() => {
        if (source === next) d.resolve();
      }, [source]);
      return (
        <ul>
          {api.items.map((row) => (
            <li key={row.id}>{`${row.id}:${row.read ? "read" : "unread"}`}</li>
          ))}
        </ul>
      );
    }
    view = await mount(<GapProbe source={ROWS} />);
    const { done } = await call(() => api.hide("b", () => d.promise));
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      view.root.render(<GapProbe source={next} />);
      await done;
      await new Promise((resolve) => window.setTimeout(resolve, 20));
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = true;
    }
    expect(text()).toBe("a:unread c:unread");
  });

  it("keeps derived items referentially stable with an inline getId while changes are live", async () => {
    const seen: (readonly Row[])[] = [];
    function Inline({ source }: { source: readonly Row[] }) {
      api = useOptimisticList(source, (row) => row.id);
      seen.push(api.items);
      return null;
    }
    view = await mount(<Inline source={ROWS} />);
    const d = deferred();
    await call(() => api.hide("b", () => d.promise));
    await view.rerender(<Inline source={ROWS} />);
    await view.rerender(<Inline source={ROWS} />);
    const last = seen[seen.length - 1];
    expect(last.map((row) => row.id)).toEqual(["a", "c"]);
    expect(seen[seen.length - 2]).toBe(last);
    expect(seen[seen.length - 3]).toBe(last);
  });
});
