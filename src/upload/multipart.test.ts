import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isAbortError, readErrorInfo } from "../errors/error-info";
import { UploadRequestError, uploadMultipart } from "./multipart";

class FakeXhr {
  static instances: FakeXhr[] = [];
  method = "";
  url = "";
  withCredentials = false;
  headers: Record<string, string> = {};
  body: FormData | null = null;
  status = 0;
  responseText = "";
  aborted = false;
  upload: { onprogress: ((event: unknown) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXhr.instances.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(key: string, value: string) {
    this.headers[key] = value;
  }
  send(body: FormData) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
  progress(loaded: number, total: number, lengthComputable = true) {
    this.upload.onprogress?.({ loaded, total, lengthComputable });
  }
  respond(status: number, text: string) {
    this.status = status;
    this.responseText = text;
    this.onload?.();
  }
}

const last = () => FakeXhr.instances[FakeXhr.instances.length - 1] as FakeXhr;

beforeEach(() => {
  FakeXhr.instances = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
});
afterEach(() => vi.unstubAllGlobals());

const pdf = () => new File(["hello"], "a.pdf", { type: "application/pdf" });

describe("uploadMultipart", () => {
  it("POSTs a FormData with the default field and resolves the parsed JSON", async () => {
    const promise = uploadMultipart<{ id: string }>(pdf(), { url: "/api/upload" });
    const xhr = last();
    expect(xhr.method).toBe("POST");
    expect(xhr.url).toBe("/api/upload");
    expect(xhr.withCredentials).toBe(true);
    const sent = xhr.body?.get("file");
    expect(sent).toBeInstanceOf(File);
    expect((sent as File).name).toBe("a.pdf");
    xhr.respond(201, '{"id":"7"}');
    await expect(promise).resolves.toEqual({ id: "7" });
  });

  it("supports field, fileName, headers, credentials and ignores Content-Type", async () => {
    const promise = uploadMultipart(pdf(), {
      url: "/u",
      field: "attachment",
      fileName: "renamed.pdf",
      headers: { Authorization: "Bearer t", "content-type": "application/json" },
      credentials: "same-origin",
    });
    const xhr = last();
    expect(xhr.withCredentials).toBe(false);
    expect(xhr.headers).toEqual({ Authorization: "Bearer t" });
    expect((xhr.body?.get("attachment") as File).name).toBe("renamed.pdf");
    xhr.respond(200, "");
    await expect(promise).resolves.toBeNull();
  });

  it("appends an inferred extension to extension-less file names by default", async () => {
    const promise = uploadMultipart(new File(["x"], "IMG_0001", { type: "image/jpeg" }), { url: "/u" });
    expect((last().body?.get("file") as File).name).toBe("IMG_0001.jpg");
    last().respond(200, "{}");
    await promise;
  });

  it("uses a custom parse", async () => {
    const promise = uploadMultipart(pdf(), { url: "/u", parse: (xhr) => xhr.responseText.length });
    last().respond(200, "abcd");
    await expect(promise).resolves.toBe(4);
  });

  it("rejects when parse throws", async () => {
    const promise = uploadMultipart(pdf(), {
      url: "/u",
      parse: () => {
        throw new Error("bad shape");
      },
    });
    last().respond(200, "{}");
    await expect(promise).rejects.toThrow("bad shape");
  });

  it("reports progress ratios and ignores non-computable events", async () => {
    const onProgress = vi.fn();
    const promise = uploadMultipart(pdf(), { url: "/u", onProgress });
    last().progress(1, 4);
    last().progress(9, 0);
    last().progress(2, 4, false);
    last().progress(5, 4);
    expect(onProgress.mock.calls).toEqual([[{ loaded: 1, total: 4, ratio: 0.25 }], [{ loaded: 5, total: 4, ratio: 1 }]]);
    last().respond(200, "{}");
    await promise;
  });

});

describe("uploadMultipart: failures", () => {
  it("rejects non-2xx with status and the parsed body as detail (413)", async () => {
    const promise = uploadMultipart(pdf(), { url: "/u" });
    last().respond(413, '{"detail":"文件过大","code":"file_too_large"}');
    const error = (await promise.catch((e: unknown) => e)) as UploadRequestError;
    expect(error).toBeInstanceOf(UploadRequestError);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(413);
    expect(error.message).toBe("文件过大");
    expect(error.detail).toEqual({ detail: "文件过大", code: "file_too_large" });
    const info = readErrorInfo(error);
    expect(info.kind).toBe("http");
    expect(info.status).toBe(413);
    expect(info.code).toBe("file_too_large");
    expect(info.message).toBe("文件过大");
  });

  it("uses a generic message that readErrorInfo ignores when the body is not JSON", async () => {
    const promise = uploadMultipart(pdf(), { url: "/u" });
    last().respond(502, "<html>bad gateway</html>");
    const error = (await promise.catch((e: unknown) => e)) as UploadRequestError;
    expect(error.status).toBe(502);
    expect(error.detail).toBeNull();
    expect(readErrorInfo(error)).toMatchObject({ kind: "http", status: 502, message: null });
  });

  it("falls back to body.message", async () => {
    const promise = uploadMultipart(pdf(), { url: "/u" });
    last().respond(422, '{"message":"类型不支持"}');
    await expect(promise).rejects.toThrow("类型不支持");
  });

  it("rejects network errors as a network-kind error", async () => {
    const promise = uploadMultipart(pdf(), { url: "/u" });
    last().onerror?.();
    const error = await promise.catch((e: unknown) => e);
    expect(readErrorInfo(error).kind).toBe("network");
  });

});

describe("uploadMultipart: abort", () => {
  it("aborts via signal with an AbortError and stops listening afterwards", async () => {
    const controller = new AbortController();
    const promise = uploadMultipart(pdf(), { url: "/u", signal: controller.signal });
    controller.abort();
    const error = (await promise.catch((e: unknown) => e)) as DOMException;
    expect(last().aborted).toBe(true);
    expect(error).toBeInstanceOf(DOMException);
    expect(error.name).toBe("AbortError");
    expect(isAbortError(error)).toBe(true);
  });

  it("rejects immediately without sending when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(uploadMultipart(pdf(), { url: "/u", signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(FakeXhr.instances).toHaveLength(0);
  });

  it("does not abort a finished request when the signal fires later", async () => {
    const controller = new AbortController();
    const promise = uploadMultipart(pdf(), { url: "/u", signal: controller.signal });
    last().respond(200, "{}");
    await promise;
    controller.abort();
    expect(last().aborted).toBe(false);
  });
});
