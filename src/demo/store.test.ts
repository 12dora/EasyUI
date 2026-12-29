// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import { createDemoStore } from "./store";

interface State {
  theme: string;
  edits: string[];
}

const initial = (): State => ({ theme: "light", edits: [] });
const KEY = "demo:test-store";

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("createDemoStore · memory", () => {
  it("returns a stable snapshot until changed, supports updater form and notifies subscribers", () => {
    const store = createDemoStore({ initial });
    const first = store.get();
    expect(store.get()).toBe(first);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.set((prev) => ({ ...prev, edits: [...prev.edits, "a"] }));
    expect(store.get()).toEqual({ theme: "light", edits: ["a"] });
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    store.set({ theme: "dark", edits: [] });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("reset restores a fresh initial value", () => {
    const store = createDemoStore({ initial });
    store.set({ theme: "dark", edits: ["x"] });
    store.reset();
    expect(store.get()).toEqual(initial());
  });

  it("never touches sessionStorage unless persist is set", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    createDemoStore({ initial }).set({ theme: "dark", edits: [] });
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe("createDemoStore · persist: session", () => {
  const make = (extra: { version?: number } = {}) => createDemoStore<State>({ initial, persist: "session", storageKey: KEY, ...extra });

  it("survives a full reload (a second store on the same key) within the tab session", () => {
    make().set({ theme: "dark", edits: ["row-1"] });
    expect(JSON.parse(window.sessionStorage.getItem(KEY) ?? "null")).toEqual({ v: 1, data: { theme: "dark", edits: ["row-1"] } });
    expect(make().get()).toEqual({ theme: "dark", edits: ["row-1"] });
  });

  it("does not write on read, and reset clears the stored copy", () => {
    const store = make();
    store.get();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    store.set({ theme: "dark", edits: [] });
    store.reset();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    expect(make().get()).toEqual(initial());
  });

  it("discards an archive written by another version", () => {
    make({ version: 1 }).set({ theme: "dark", edits: [] });
    expect(make({ version: 2 }).get()).toEqual(initial());
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it.each(["{not json", "null", "42", '{"v":1}', '{"data":{}}'])("falls back to initial on corrupted archive %s", (raw) => {
    window.sessionStorage.setItem(KEY, raw);
    expect(make().get()).toEqual(initial());
  });

  it("drops data rejected by validate", () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ v: 1, data: { theme: 1 } }));
    const store = createDemoStore<State>({
      initial,
      persist: "session",
      storageKey: KEY,
      validate: (value): value is State => typeof (value as State | null)?.theme === "string",
    });
    expect(store.get()).toEqual(initial());
  });

  it("stays in memory when storage reads and writes throw", () => {
    const blocked = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    const store = createDemoStore<State>({ initial, persist: "session", storageKey: KEY, storage: blocked });
    expect(store.get()).toEqual(initial());
    expect(() => store.set({ theme: "dark", edits: [] })).not.toThrow();
    expect(store.get().theme).toBe("dark");
    expect(() => store.reset()).not.toThrow();
    expect(store.get()).toEqual(initial());
  });

  it("stays in memory when window.sessionStorage itself throws on access", () => {
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const store = make();
    expect(store.get()).toEqual(initial());
    store.set({ theme: "dark", edits: [] });
    expect(store.get().theme).toBe("dark");
  });

  it("keeps working when the state cannot be serialized", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const store = createDemoStore<Record<string, unknown>>({ initial: () => ({}), persist: "session", storageKey: KEY });
    expect(() => store.set(circular)).not.toThrow();
    expect(store.get()).toBe(circular);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });
});
