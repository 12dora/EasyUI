import { describe, expect, it, vi } from "vitest";

import {
  defaultRetryDelay,
  defaultShouldRetry,
  nextSpeed,
  uploadChunked,
  type ChunkSession,
} from "./chunked";

const fileOf = (size: number) => new File([new Uint8Array(size)], "big.bin");

interface Call {
  index: number;
  size: number;
}

function makeSession(chunkSize: number, uploadedBytes = 0, failures: Array<unknown> = []) {
  const calls: Call[] = [];
  let received = uploadedBytes;
  const put = vi.fn(async (index: number, blob: Blob) => {
    calls.push({ index, size: blob.size });
    const failure = failures.shift();
    if (failure !== undefined) throw failure;
    received += blob.size;
    return { uploadedBytes: received };
  });
  const complete = vi.fn(async (_extra?: { signal?: AbortSignal }) => ({ done: true }));
  const session: ChunkSession = { chunkSize, uploadedBytes, put, complete };
  return { session, calls, put, complete };
}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`http ${status}`);
  }
}

const noSleep = () => Promise.resolve();

describe("uploadChunked", () => {
  it("slices the file by chunkSize, reports progress and completes", async () => {
    const { session, calls, complete } = makeSession(4);
    const progress: Array<[number, number]> = [];
    const result = await uploadChunked({
      file: fileOf(10),
      openSession: async () => session,
      onProgress: (p) => progress.push([p.loaded, p.total]),
    });
    expect(result).toEqual({ done: true });
    expect(calls).toEqual([
      { index: 0, size: 4 },
      { index: 1, size: 4 },
      { index: 2, size: 2 },
    ]);
    expect(progress).toEqual([
      [0, 10],
      [4, 10],
      [8, 10],
      [10, 10],
    ]);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("resumes from the session's uploadedBytes", async () => {
    const { session, calls } = makeSession(4, 8);
    const first: number[] = [];
    await uploadChunked({
      file: fileOf(10),
      openSession: async () => session,
      onProgress: (p) => first.push(p.loaded),
    });
    expect(calls).toEqual([{ index: 2, size: 2 }]);
    expect(first[0]).toBe(8);
  });

  it("only completes when everything is already uploaded, and handles empty files", async () => {
    const done = makeSession(4, 10);
    await uploadChunked({ file: fileOf(10), openSession: async () => done.session });
    expect(done.put).not.toHaveBeenCalled();
    expect(done.complete).toHaveBeenCalledTimes(1);

    const empty = makeSession(4);
    const ratios: number[] = [];
    await uploadChunked({ file: fileOf(0), openSession: async () => empty.session, onProgress: (p) => ratios.push(p.ratio) });
    expect(empty.put).not.toHaveBeenCalled();
    expect(ratios).toEqual([1]);
  });

});

describe("uploadChunked: retries", () => {
  it("retries a failed chunk with backoff and then succeeds", async () => {
    const { session, calls } = makeSession(5, 0, [new TypeError("Failed to fetch"), new HttpError(503)]);
    const sleep = vi.fn(noSleep);
    await uploadChunked({ file: fileOf(5), openSession: async () => session, sleep });
    expect(calls).toHaveLength(3);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  it("gives up after `retries` retries and throws the last error", async () => {
    const boom = [new HttpError(500), new HttpError(500), new HttpError(500)];
    const { session, calls } = makeSession(5, 0, [...boom]);
    const sleep = vi.fn(noSleep);
    await expect(uploadChunked({ file: fileOf(5), openSession: async () => session, sleep, retries: 2 })).rejects.toBe(
      boom[2],
    );
    expect(calls).toHaveLength(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("does not retry 4xx business errors but retries 408 / 429", async () => {
    const bad = new HttpError(413);
    const rejected = makeSession(5, 0, [bad]);
    await expect(uploadChunked({ file: fileOf(5), openSession: async () => rejected.session, sleep: noSleep })).rejects.toBe(bad);
    expect(rejected.calls).toHaveLength(1);

    const throttled = makeSession(5, 0, [new HttpError(429), new HttpError(408)]);
    await uploadChunked({ file: fileOf(5), openSession: async () => throttled.session, sleep: noSleep });
    expect(throttled.calls).toHaveLength(3);
  });

  it("supports retries: 0, a custom shouldRetry and retryDelay", async () => {
    const none = makeSession(5, 0, [new TypeError("Failed to fetch")]);
    await expect(uploadChunked({ file: fileOf(5), openSession: async () => none.session, retries: 0 })).rejects.toThrow();
    expect(none.calls).toHaveLength(1);

    const custom = makeSession(5, 0, [new HttpError(400)]);
    const sleep = vi.fn(noSleep);
    await uploadChunked({
      file: fileOf(5),
      openSession: async () => custom.session,
      shouldRetry: () => true,
      retryDelay: () => 7,
      sleep,
    });
    expect(sleep).toHaveBeenCalledWith(7, undefined);
  });

});

describe("uploadChunked: progress", () => {
  it("accepts a server-reported position ahead of the sent bytes (resume alignment)", async () => {
    const calls: number[] = [];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 0,
      put: async (index) => {
        calls.push(index);
        return { uploadedBytes: 8 };
      },
      complete: async () => "ok",
    };
    await uploadChunked({ file: fileOf(8), openSession: async () => session });
    expect(calls).toEqual([0]);
  });

  it("computes a moving-average speed with an injectable clock", async () => {
    const { session } = makeSession(4);
    let t = 0;
    const clock = [0, 1000, 1000, 3000, 3000, 4000];
    const speeds: number[] = [];
    await uploadChunked({
      file: fileOf(8),
      openSession: async () => session,
      now: () => clock[t++] ?? 0,
      onProgress: (p) => speeds.push(p.bytesPerSecond),
    });
    // 第一片 4B/1s=4;第二片样本 4B/2s=2 → 4*0.7+2*0.3=3.4
    expect(speeds[0]).toBe(0);
    expect(speeds[1]).toBe(4);
    expect(speeds[2]).toBeCloseTo(3.4);
  });

});

describe("uploadChunked: abort", () => {
  it("aborts before opening a session when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const openSession = vi.fn();
    await expect(uploadChunked({ file: fileOf(4), openSession, signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(openSession).not.toHaveBeenCalled();
  });

  it("aborts mid-upload without retrying, passing the signal to put", async () => {
    const controller = new AbortController();
    const seen: Array<AbortSignal | undefined> = [];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 0,
      put: vi.fn(async (_index: number, _blob: Blob, extra: { signal?: AbortSignal }) => {
        seen.push(extra.signal);
        controller.abort();
        throw new TypeError("Failed to fetch");
      }),
      complete: vi.fn(async () => "ok"),
    };
    await expect(
      uploadChunked({ file: fileOf(8), openSession: async () => session, signal: controller.signal, sleep: noSleep }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(session.put).toHaveBeenCalledTimes(1);
    expect(seen[0]).toBe(controller.signal);
    expect(session.complete).not.toHaveBeenCalled();
  });

  it("aborts during the backoff sleep (default sleep)", async () => {
    vi.useFakeTimers();
    try {
      const controller = new AbortController();
      const { session, calls } = makeSession(4, 0, [new TypeError("Failed to fetch")]);
      const promise = uploadChunked({ file: fileOf(4), openSession: async () => session, signal: controller.signal });
      const caught = promise.catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(10);
      controller.abort();
      expect(await caught).toMatchObject({ name: "AbortError" });
      expect(calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries after the default sleep elapses", async () => {
    vi.useFakeTimers();
    try {
      const { session, calls } = makeSession(4, 0, [new TypeError("Failed to fetch")]);
      const promise = uploadChunked({ file: fileOf(4), openSession: async () => session });
      await vi.advanceTimersByTimeAsync(1000);
      await expect(promise).resolves.toEqual({ done: true });
      expect(calls).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

});

describe("uploadChunked: session errors", () => {
  it("rejects a non-positive chunkSize", async () => {
    const { session } = makeSession(0);
    await expect(uploadChunked({ file: fileOf(4), openSession: async () => session })).rejects.toThrow(RangeError);
  });

  it("propagates openSession and complete failures", async () => {
    await expect(
      uploadChunked({
        file: fileOf(4),
        openSession: async () => {
          throw new Error("no session");
        },
      }),
    ).rejects.toThrow("no session");
    const { session } = makeSession(4);
    session.complete = async () => {
      throw new Error("no complete");
    };
    await expect(uploadChunked({ file: fileOf(4), openSession: async () => session })).rejects.toThrow("no complete");
  });
});

describe("helpers", () => {
  it("nextSpeed ignores non-positive elapsed time and averages otherwise", () => {
    expect(nextSpeed(5, 100, 0)).toBe(5);
    expect(nextSpeed(0, 100, 1000)).toBe(100);
    expect(nextSpeed(100, 0, 1000)).toBeCloseTo(70);
  });

  it("defaultRetryDelay doubles and caps at 16s", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(defaultRetryDelay)).toEqual([1000, 2000, 4000, 8000, 16000, 16000, 16000]);
  });

  it("defaultShouldRetry classifies errors", () => {
    expect(defaultShouldRetry(new TypeError("Failed to fetch"))).toBe(true);
    expect(defaultShouldRetry(new HttpError(500))).toBe(true);
    expect(defaultShouldRetry(new HttpError(404))).toBe(false);
    expect(defaultShouldRetry(new DOMException("x", "AbortError"))).toBe(false);
  });
});
