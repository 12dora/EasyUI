import { describe, expect, it, vi } from "vitest";

import { readErrorInfo } from "../errors/error-info";
import { UPLOAD_STALLED, uploadChunked, type ChunkSession } from "./chunked";

const fileOf = (size: number) => new File([new Uint8Array(size)], "big.bin");

interface Call {
  index: number;
  size: number;
}

function makeSession(chunkSize: number) {
  const complete = vi.fn(async (_extra?: { signal?: AbortSignal }) => ({ done: true }));
  const put = vi.fn(async (_index: number, blob: Blob) => ({ uploadedBytes: blob.size }));
  const session: ChunkSession = { chunkSize, uploadedBytes: 0, put, complete };
  return { session, complete };
}

describe("uploadChunked — server-authoritative progress and index addressing", () => {
  it("treats a non-advancing server report as a stall and throws UPLOAD_STALLED after 3 rounds", async () => {
    const calls: number[] = [];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 0,
      put: async (index) => {
        calls.push(index);
        return { uploadedBytes: 0 };
      },
      complete: vi.fn(async () => "ok"),
    };
    const error = (await uploadChunked({ file: fileOf(8), openSession: async () => session }).catch(
      (e: unknown) => e,
    )) as Error & { code?: string };
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(UPLOAD_STALLED);
    expect(readErrorInfo(error).code).toBe("UPLOAD_STALLED");
    expect(calls).toEqual([0, 0, 0]);
    expect(session.complete).not.toHaveBeenCalled();
  });

  it("honours maxStalls", async () => {
    const put = vi.fn(async () => ({ uploadedBytes: 0 }));
    const session: ChunkSession = { chunkSize: 4, uploadedBytes: 0, put, complete: async () => "ok" };
    await expect(uploadChunked({ file: fileOf(8), openSession: async () => session, maxStalls: 5 })).rejects.toMatchObject({
      code: UPLOAD_STALLED,
    });
    expect(put).toHaveBeenCalledTimes(5);
  });

  it("follows a server report that moves backwards and resends from there", async () => {
    // 第一次回报 8(前进), 第二次回报 4(倒退: 另一个标签页 / 409 对齐), 之后正常。
    const reports = [8, 4, 8, 12];
    const calls: Call[] = [];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 4,
      put: async (index, blob) => {
        calls.push({ index, size: blob.size });
        return { uploadedBytes: reports.shift() ?? 12 };
      },
      complete: async () => "ok",
    };
    const seen: number[] = [];
    await uploadChunked({
      file: fileOf(12),
      openSession: async () => session,
      onProgress: (p) => seen.push(p.loaded),
    });
    expect(calls.map((c) => c.index)).toEqual([1, 2, 1, 2]);
    expect(seen).toEqual([4, 8, 4, 8, 12]);
  });

  it("resets the stall counter when progress resumes", async () => {
    const reports = [0, 0, 4, 4, 4, 8];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 0,
      put: async () => ({ uploadedBytes: reports.shift() ?? 8 }),
      complete: async () => "ok",
    };
    await expect(uploadChunked({ file: fileOf(8), openSession: async () => session })).resolves.toBe("ok");
  });
});

describe("uploadChunked — server report normalisation", () => {
  it("falls back to the sent bytes when the server omits or garbles uploadedBytes", async () => {
    const reports: unknown[] = [undefined, Number.NaN, "x"];
    const calls: number[] = [];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 0,
      put: async (index) => {
        calls.push(index);
        return { uploadedBytes: reports.shift() as number };
      },
      complete: async () => "ok",
    };
    await uploadChunked({ file: fileOf(12), openSession: async () => session });
    expect(calls).toEqual([0, 1, 2]);
  });

  it("clamps the server report into 0..total", async () => {
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 0,
      put: async () => ({ uploadedBytes: 999 }),
      complete: async () => "ok",
    };
    const seen: number[] = [];
    await uploadChunked({ file: fileOf(8), openSession: async () => session, onProgress: (p) => seen.push(p.loaded) });
    expect(seen).toEqual([0, 8]);
    const negative: ChunkSession = { ...session, uploadedBytes: -5 };
    const first: number[] = [];
    await uploadChunked({ file: fileOf(4), openSession: async () => negative, onProgress: (p) => first.push(p.loaded) });
    expect(first[0]).toBe(0);
  });
});

describe("uploadChunked — resume addressing and signal", () => {
  it("addresses chunks by index: a mid-chunk resume position resends the whole chunk", async () => {
    const calls: Call[] = [];
    const reports = [8, 10];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 6,
      put: async (index, blob) => {
        calls.push({ index, size: blob.size });
        return { uploadedBytes: reports.shift() ?? 10 };
      },
      complete: async () => "ok",
    };
    await uploadChunked({ file: fileOf(10), openSession: async () => session });
    // 偏移 6 → 序号 1 从字节 4 起整片 4 字节, 而不是把 [6,10) 塞进序号 1
    expect(calls).toEqual([
      { index: 1, size: 4 },
      { index: 2, size: 2 },
    ]);
  });

  it("sends the right bytes for each index", async () => {
    const bytes = Uint8Array.from({ length: 10 }, (_, i) => i);
    const file = new File([bytes], "x.bin");
    const received: number[][] = [];
    const session: ChunkSession = {
      chunkSize: 4,
      uploadedBytes: 6,
      put: async (_index, blob) => {
        received.push([...new Uint8Array(await blob.arrayBuffer())]);
        return { uploadedBytes: Math.min(10, 4 * (received.length + 1)) };
      },
      complete: async () => "ok",
    };
    await uploadChunked({ file, openSession: async () => session });
    expect(received).toEqual([
      [4, 5, 6, 7],
      [8, 9],
    ]);
  });

  it("passes the signal to openSession and complete", async () => {
    const controller = new AbortController();
    const { session, complete } = makeSession(4);
    const openSession = vi.fn(async (_extra?: { signal?: AbortSignal }) => session);
    await uploadChunked({ file: fileOf(4), openSession, signal: controller.signal });
    expect(openSession).toHaveBeenCalledWith({ signal: controller.signal });
    expect(complete).toHaveBeenCalledWith({ signal: controller.signal });
  });
});
