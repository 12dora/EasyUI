import { describe, expect, it } from "vitest";

import { ENTITY_RECENT_DEFAULT_MAX, dedupeById, pushEntityRecent, readEntityRecent, type EntityRecentStorage } from "./entity-recent";

interface Row {
  id: string;
  name: string;
}

function memoryStorage(initial: Record<string, string> = {}): EntityRecentStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const KEY = "app.recent.customers";
const row = (id: string): Row => ({ id, name: `客户${id}` });

describe("readEntityRecent", () => {
  it("returns an empty list when nothing is stored", () => {
    expect(readEntityRecent<Row>({ storageKey: KEY, storage: memoryStorage() })).toEqual([]);
  });

  it("ignores corrupt JSON, non-arrays and entries without a string id", () => {
    expect(readEntityRecent({ storageKey: KEY, storage: memoryStorage({ [KEY]: "{not json" }) })).toEqual([]);
    expect(readEntityRecent({ storageKey: KEY, storage: memoryStorage({ [KEY]: '{"id":"1"}' }) })).toEqual([]);
    const mixed = JSON.stringify([row("1"), { id: 2 }, null, "x", row("3")]);
    expect(readEntityRecent<Row>({ storageKey: KEY, storage: memoryStorage({ [KEY]: mixed }) }).map((r) => r.id)).toEqual(["1", "3"]);
  });

  it("runs parse on every entry and drops nulls, throws and results without an id", () => {
    const stored = JSON.stringify([row("1"), { id: "2" }, row("3"), row("4")]);
    const parse = (raw: unknown): Row | null => {
      const value = raw as Partial<Row>;
      if (value.id === "3") throw new Error("bad");
      if (value.id === "4") return { name: "no id" } as Row;
      return typeof value.name === "string" ? (value as Row) : null;
    };
    expect(readEntityRecent<Row>({ storageKey: KEY, storage: memoryStorage({ [KEY]: stored }), parse })).toEqual([row("1")]);
  });

  it("applies parse to the existing list when pushing", () => {
    const storage = memoryStorage({ [KEY]: JSON.stringify([{ id: "legacy" }, row("1")]) });
    const parse = (raw: unknown): Row | null => (typeof (raw as Partial<Row>).name === "string" ? (raw as Row) : null);
    expect(pushEntityRecent({ storageKey: KEY, storage, parse }, [row("2")]).map((r) => r.id)).toEqual(["2", "1"]);
  });

  it("treats a throwing storage as empty", () => {
    const storage: EntityRecentStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => undefined,
    };
    expect(readEntityRecent({ storageKey: KEY, storage })).toEqual([]);
  });

  it("caps to max when reading", () => {
    const stored = JSON.stringify(["1", "2", "3", "4"].map(row));
    expect(readEntityRecent<Row>({ storageKey: KEY, max: 2, storage: memoryStorage({ [KEY]: stored }) }).map((r) => r.id)).toEqual(["1", "2"]);
  });
});

describe("pushEntityRecent", () => {
  it("puts the newest pick first and dedupes by id", () => {
    const storage = memoryStorage();
    pushEntityRecent({ storageKey: KEY, storage }, [row("1")]);
    pushEntityRecent({ storageKey: KEY, storage }, [row("2")]);
    const next = pushEntityRecent({ storageKey: KEY, storage }, [{ id: "1", name: "改名后" }]);
    expect(next).toEqual([{ id: "1", name: "改名后" }, row("2")]);
    expect(JSON.parse(storage.data[KEY] ?? "[]")).toEqual(next);
  });

  it("keeps at most 8 entries by default and honours max", () => {
    const storage = memoryStorage();
    for (let i = 0; i < 12; i += 1) pushEntityRecent({ storageKey: KEY, storage }, [row(String(i))]);
    const all = readEntityRecent<Row>({ storageKey: KEY, storage, max: 100 });
    expect(all).toHaveLength(ENTITY_RECENT_DEFAULT_MAX);
    expect(all[0]?.id).toBe("11");
    expect(pushEntityRecent({ storageKey: KEY, storage, max: 3 }, [row("x")]).map((r) => r.id)).toEqual(["x", "11", "10"]);
  });

  it("keeps separate lists per storage key", () => {
    const storage = memoryStorage();
    pushEntityRecent({ storageKey: "a", storage }, [row("1")]);
    pushEntityRecent({ storageKey: "b", storage }, [row("2")]);
    expect(readEntityRecent<Row>({ storageKey: "a", storage }).map((r) => r.id)).toEqual(["1"]);
  });

  it("still returns the new list when writing throws", () => {
    const storage: EntityRecentStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(pushEntityRecent({ storageKey: KEY, storage }, [row("1")])).toEqual([row("1")]);
  });

  it("returns an empty list when max is not positive", () => {
    expect(pushEntityRecent({ storageKey: KEY, storage: memoryStorage(), max: 0 }, [row("1")])).toEqual([]);
  });
});

describe("dedupeById", () => {
  it("keeps the first occurrence", () => {
    expect(dedupeById([{ id: "1", n: 1 }, { id: "1", n: 2 }, { id: "2", n: 3 }])).toEqual([{ id: "1", n: 1 }, { id: "2", n: 3 }]);
  });
});
