import { describe, expect, it, vi } from "vitest";

import { ATTACHMENT_SCHEME, attachmentIdOf, createDisplayUrlCache, resolveStoredSrc } from "./display-url-cache";

function setup(maxEntries?: number) {
  let n = 0;
  const created: string[] = [];
  const revoked: string[] = [];
  const cache = createDisplayUrlCache({
    maxEntries,
    createUrl: () => {
      n += 1;
      created.push(`blob:${n}`);
      return `blob:${n}`;
    },
    revokeUrl: (url) => revoked.push(url),
  });
  return { cache, created, revoked };
}

const blobOf = () => Promise.resolve(new Blob(["x"]));

describe("attachmentIdOf", () => {
  it("extracts the id", () => {
    expect(ATTACHMENT_SCHEME).toBe("attachment:");
    expect(attachmentIdOf("attachment:abc")).toBe("abc");
    expect(attachmentIdOf("  Attachment: abc-1  ")).toBe("abc-1");
  });

  it("returns null for other schemes and empty ids", () => {
    expect(attachmentIdOf("https://x/attachment:1")).toBeNull();
    expect(attachmentIdOf("attachment:")).toBeNull();
    expect(attachmentIdOf("attachment:   ")).toBeNull();
    expect(attachmentIdOf("")).toBeNull();
  });
});

describe("createDisplayUrlCache", () => {
  it("loads once and serves later resolves from cache", async () => {
    const { cache } = setup();
    const load = vi.fn(blobOf);
    expect(await cache.resolve("a", load)).toBe("blob:1");
    expect(await cache.resolve("a", load)).toBe("blob:1");
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.peek("a")).toBe("blob:1");
    expect(cache.peek("zzz")).toBeUndefined();
  });

  it("shares one in-flight load between concurrent resolves", async () => {
    const { cache, created } = setup();
    let release: (blob: Blob) => void = () => undefined;
    const load = vi.fn(() => new Promise<Blob>((resolve) => (release = resolve)));
    const first = cache.resolve("a", load);
    const second = cache.resolve("a", load);
    release(new Blob(["x"]));
    expect(await first).toBe("blob:1");
    expect(await second).toBe("blob:1");
    expect(load).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
  });

  it("does not cache a rejected load and lets sharers see the rejection", async () => {
    const { cache } = setup();
    const fail = vi.fn(() => Promise.reject(new Error("boom")));
    const first = cache.resolve("a", fail);
    const second = cache.resolve("a", fail);
    await expect(first).rejects.toThrow("boom");
    await expect(second).rejects.toThrow("boom");
    expect(fail).toHaveBeenCalledTimes(1);
    expect(cache.peek("a")).toBeUndefined();
    expect(await cache.resolve("a", blobOf)).toBe("blob:1");
  });

  it("turns a synchronously throwing load into a rejection", async () => {
    const { cache } = setup();
    await expect(
      cache.resolve("a", () => {
        throw new Error("sync");
      }),
    ).rejects.toThrow("sync");
    expect(await cache.resolve("a", blobOf)).toBe("blob:1");
  });

});

describe("createDisplayUrlCache: eviction", () => {
  it("evicts the least recently used entry and revokes it", async () => {
    const { cache, revoked } = setup(2);
    await cache.resolve("a", blobOf);
    await cache.resolve("b", blobOf);
    await cache.resolve("a", blobOf); // 刷新 a, 最久未用变成 b
    await cache.resolve("c", blobOf);
    expect(revoked).toEqual(["blob:2"]);
    expect(cache.peek("b")).toBeUndefined();
    expect(cache.peek("a")).toBe("blob:1");
    expect(cache.peek("c")).toBe("blob:3");
  });

  it("peek does not refresh recency", async () => {
    const { cache, revoked } = setup(2);
    await cache.resolve("a", blobOf);
    await cache.resolve("b", blobOf);
    cache.peek("a");
    await cache.resolve("c", blobOf);
    expect(revoked).toEqual(["blob:1"]);
  });

  it("defaults to 64 entries and clamps maxEntries to at least 1", async () => {
    const { cache, revoked } = setup();
    for (let i = 0; i < 65; i += 1) await cache.resolve(`id${i}`, blobOf);
    expect(revoked).toEqual(["blob:1"]);
    const tiny = setup(0);
    await tiny.cache.resolve("a", blobOf);
    await tiny.cache.resolve("b", blobOf);
    expect(tiny.revoked).toEqual(["blob:1"]);
    expect(tiny.cache.peek("b")).toBe("blob:2");
  });

  it("drop revokes one entry and allows reloading", async () => {
    const { cache, revoked } = setup();
    await cache.resolve("a", blobOf);
    cache.drop("a");
    cache.drop("missing");
    expect(revoked).toEqual(["blob:1"]);
    expect(cache.peek("a")).toBeUndefined();
    expect(await cache.resolve("a", blobOf)).toBe("blob:2");
  });

});

describe("createDisplayUrlCache: lifecycle", () => {
  it("clear revokes everything", async () => {
    const { cache, revoked } = setup();
    await cache.resolve("a", blobOf);
    await cache.resolve("b", blobOf);
    cache.clear();
    expect(revoked.sort()).toEqual(["blob:1", "blob:2"]);
    expect(cache.peek("a")).toBeUndefined();
    expect(cache.peek("b")).toBeUndefined();
  });

  it("discards a load that finishes after clear / drop, creating no URL", async () => {
    const { cache, created } = setup();
    let release: (blob: Blob) => void = () => undefined;
    const pending = cache.resolve("a", () => new Promise<Blob>((resolve) => (release = resolve)));
    cache.clear();
    release(new Blob(["x"]));
    expect(await pending).toBe("");
    expect(created).toHaveLength(0);
    expect(cache.peek("a")).toBeUndefined();

    const second = cache.resolve("b", () => new Promise<Blob>((resolve) => (release = resolve)));
    cache.drop("b");
    release(new Blob(["x"]));
    expect(await second).toBe("");
    expect(created).toHaveLength(0);
  });

  it("uses URL.createObjectURL / revokeObjectURL by default", async () => {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:default");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    try {
      const cache = createDisplayUrlCache();
      expect(await cache.resolve("a", blobOf)).toBe("blob:default");
      cache.clear();
      expect(create).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith("blob:default");
    } finally {
      create.mockRestore();
      revoke.mockRestore();
    }
  });
});

describe("createDisplayUrlCache — acquire / release", () => {
  it("never evicts a referenced entry; over-capacity entries are revoked once released", async () => {
    const { cache, revoked } = setup(2);
    const a = await cache.acquire("a", blobOf);
    const b = await cache.acquire("b", blobOf);
    const c = await cache.acquire("c", blobOf);
    expect([a.url, b.url, c.url]).toEqual(["blob:1", "blob:2", "blob:3"]);
    expect(revoked).toEqual([]);
    a.release();
    expect(revoked).toEqual(["blob:1"]);
    expect(cache.peek("a")).toBeUndefined();
    b.release();
    c.release();
    expect(revoked).toEqual(["blob:1"]);
    expect(cache.peek("b")).toBe("blob:2");
    expect(cache.peek("c")).toBe("blob:3");
  });

  it("evicts LRU among unreferenced entries only", async () => {
    const { cache, revoked } = setup(2);
    const a = await cache.acquire("a", blobOf);
    await cache.resolve("b", blobOf);
    await cache.resolve("c", blobOf); // 超限: a 有引用, 淘汰最久未用的无引用项 b
    expect(revoked).toEqual(["blob:2"]);
    expect(cache.peek("a")).toBe("blob:1");
    a.release();
  });

  it("keeps a just-loaded entry even when everything else is referenced", async () => {
    const { cache, revoked } = setup(1);
    const a = await cache.acquire("a", blobOf);
    expect(await cache.resolve("b", blobOf)).toBe("blob:2");
    expect(revoked).toEqual([]);
    expect(cache.peek("b")).toBe("blob:2");
    a.release(); // 释放即「刚用过」, 淘汰落在更久未用的 b 上
    expect(revoked).toEqual(["blob:2"]);
    expect(cache.peek("a")).toBe("blob:1");
  });

  it("counts references: the entry survives until the last release", async () => {
    const { cache, revoked } = setup(1);
    const first = await cache.acquire("a", blobOf);
    const second = await cache.acquire("a", blobOf);
    expect(second.url).toBe(first.url);
    first.release();
    const other = await cache.acquire("b", blobOf);
    expect(revoked).toEqual([]);
    second.release();
    expect(revoked).toEqual(["blob:1"]);
    other.release();
  });
});

describe("createDisplayUrlCache — reference counting", () => {
  it("release is idempotent", async () => {
    const { cache, revoked } = setup(1);
    const first = await cache.acquire("a", blobOf);
    const second = await cache.acquire("a", blobOf);
    first.release();
    first.release();
    const other = await cache.acquire("b", blobOf);
    expect(revoked).toEqual([]);
    second.release();
    expect(revoked).toEqual(["blob:1"]);
    other.release();
  });

  it("shares one in-flight load and holds references taken while loading", async () => {
    const { cache, revoked, created } = setup(1);
    let release: (blob: Blob) => void = () => undefined;
    const load = vi.fn(() => new Promise<Blob>((resolve) => (release = resolve)));
    const held = cache.acquire("a", load);
    const plain = cache.resolve("a", load);
    release(new Blob(["x"]));
    const handle = await held;
    expect(await plain).toBe(handle.url);
    expect(load).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
    const other = await cache.acquire("b", blobOf);
    expect(revoked).toEqual([]);
    expect(cache.peek("a")).toBe("blob:1");
    handle.release();
    expect(revoked).toEqual(["blob:1"]);
    other.release();
  });
});

describe("createDisplayUrlCache — acquire edge cases", () => {
  it("keeps the entry alive across loads finishing in the same tick", async () => {
    const { cache, revoked } = setup(1);
    const [a, b] = await Promise.all([cache.acquire("a", blobOf), cache.acquire("b", blobOf)]);
    expect(revoked).toEqual([]);
    expect([a.url, b.url]).toEqual(["blob:1", "blob:2"]);
  });

  it("does not cache a rejected load and rejects the acquire", async () => {
    const { cache } = setup();
    await expect(cache.acquire("a", () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(cache.peek("a")).toBeUndefined();
  });

  it("drop / clear revoke even referenced entries, and later release is a no-op", async () => {
    const { cache, revoked } = setup();
    const a = await cache.acquire("a", blobOf);
    const b = await cache.acquire("b", blobOf);
    cache.drop("a");
    expect(revoked).toEqual(["blob:1"]);
    cache.clear();
    expect(revoked.sort()).toEqual(["blob:1", "blob:2"]);
    a.release();
    b.release();
    expect(revoked).toHaveLength(2);
  });
});

describe("createDisplayUrlCache — handle invalidation", () => {
  it("an old handle does not release a reloaded entry for the same id", async () => {
    const { cache, revoked } = setup(1);
    const old = await cache.acquire("a", blobOf);
    cache.drop("a");
    const fresh = await cache.acquire("a", blobOf);
    old.release();
    const other = await cache.acquire("b", blobOf);
    expect(revoked).toEqual(["blob:1"]);
    expect(cache.peek("a")).toBe("blob:2");
    fresh.release();
    expect(revoked).toEqual(["blob:1", "blob:2"]);
    other.release();
  });

  it("returns an empty, harmless handle when the load is invalidated by clear", async () => {
    const { cache, created } = setup();
    let release: (blob: Blob) => void = () => undefined;
    const pending = cache.acquire("a", () => new Promise<Blob>((resolve) => (release = resolve)));
    cache.clear();
    release(new Blob(["x"]));
    const handle = await pending;
    expect(handle.url).toBe("");
    expect(() => handle.release()).not.toThrow();
    expect(created).toHaveLength(0);
  });
});

describe("createDisplayUrlCache — abort", () => {
  /** 永不结算、只记 signal 的 load。 */
  function hanging() {
    const signals: AbortSignal[] = [];
    const load = vi.fn((signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<Blob>(() => undefined);
    });
    return { load, signals };
  }

  it("an aborted caller rejects at once and the last waiter leaving aborts the shared load", async () => {
    const { cache } = setup();
    const { load, signals } = hanging();
    const a = new AbortController();
    const b = new AbortController();
    const first = cache.acquire("x", load, { signal: a.signal });
    const second = cache.acquire("x", load, { signal: b.signal });
    expect(load).toHaveBeenCalledTimes(1);
    a.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    expect(signals[0]!.aborted).toBe(false);
    b.abort();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    expect(signals[0]!.aborted).toBe(true);
  });

  it("after everyone left, a new request starts a fresh load", async () => {
    const { cache } = setup();
    const { load } = hanging();
    const gone = new AbortController();
    const abandoned = cache.resolve("x", load, { signal: gone.signal });
    gone.abort();
    await expect(abandoned).rejects.toMatchObject({ name: "AbortError" });
    void cache.resolve("x", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("an already-aborted signal never starts a load", async () => {
    const { cache } = setup();
    const { load } = hanging();
    const gone = new AbortController();
    gone.abort();
    await expect(cache.resolve("x", load, { signal: gone.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(load).not.toHaveBeenCalled();
  });

  it("drop(id) aborts that id's in-flight load, clear() aborts all of them", async () => {
    const { cache } = setup();
    const { load, signals } = hanging();
    void cache.resolve("a", load).catch(() => undefined);
    void cache.resolve("b", load).catch(() => undefined);
    void cache.resolve("c", load).catch(() => undefined);
    cache.drop("a");
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false, false]);
    cache.clear();
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true, true]);
    void cache.resolve("a", load).catch(() => undefined);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("a late blob from an abandoned load is dropped, not cached", async () => {
    const { cache, created } = setup();
    let finish: (blob: Blob) => void = () => undefined;
    const load = vi.fn(() => new Promise<Blob>((resolve) => (finish = resolve)));
    const gone = new AbortController();
    const abandoned = cache.resolve("x", load, { signal: gone.signal });
    gone.abort();
    await expect(abandoned).rejects.toBeDefined();
    finish(new Blob(["late"]));
    await Promise.resolve();
    expect(created).toEqual([]);
    expect(cache.peek("x")).toBeUndefined();
  });
});

describe("resolveStoredSrc", () => {
  it("passes http(s), data and blob URLs through", () => {
    const { cache } = setup();
    const load = vi.fn(blobOf);
    expect(resolveStoredSrc("https://x/a.png", cache, load)).toBe("https://x/a.png");
    expect(resolveStoredSrc("HTTP://x/a.png", cache, load)).toBe("HTTP://x/a.png");
    expect(resolveStoredSrc("data:image/png;base64,AA", cache, load)).toBe("data:image/png;base64,AA");
    expect(resolveStoredSrc("blob:abc", cache, load)).toBe("blob:abc");
    expect(load).not.toHaveBeenCalled();
  });

  it("resolves attachment: through the cache", async () => {
    const { cache } = setup();
    const load = vi.fn(blobOf);
    expect(await resolveStoredSrc("attachment:7", cache, load)).toBe("blob:1");
    expect(await resolveStoredSrc("attachment:7", cache, load)).toBe("blob:1");
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith("7", expect.any(AbortSignal));
  });

  it("returns an empty string for anything else", () => {
    const { cache } = setup();
    const load = vi.fn(blobOf);
    for (const src of ["", "javascript:alert(1)", "/relative.png", "attachment:", "ftp://x"]) {
      expect(resolveStoredSrc(src, cache, load)).toBe("");
    }
    expect(load).not.toHaveBeenCalled();
  });
});
