import { describe, expect, it } from "vitest";

import {
  acceptAttr,
  extensionOf,
  imageFileName,
  inferMimeType,
  inspectFile,
  mimeTypesOf,
  uploadFileName,
} from "./inspect-file";

const MB = 1024 * 1024;
const file = (name: string, type: string, size: number) => ({ name, type, size });

describe("inspectFile", () => {
  it("passes a normal file with defaults", () => {
    expect(inspectFile(file("a.pdf", "application/pdf", 1024))).toBeNull();
  });

  it("rejects empty files first", () => {
    expect(inspectFile(file("a.pdf", "application/pdf", 0), { accept: ".png", maxBytes: 1 })).toBe("empty");
  });

  it("defaults maxBytes to 20 MiB (inclusive)", () => {
    expect(inspectFile(file("a.pdf", "application/pdf", 20 * MB))).toBeNull();
    expect(inspectFile(file("a.pdf", "application/pdf", 20 * MB + 1))).toBe("tooLarge");
  });

  it("honours a custom maxBytes", () => {
    expect(inspectFile(file("a.png", "image/png", 6 * MB), { maxBytes: 5 * MB })).toBe("tooLarge");
    expect(inspectFile(file("a.png", "image/png", 5 * MB), { maxBytes: 5 * MB })).toBeNull();
  });

  it("matches accept by extension, MIME and wildcard", () => {
    expect(inspectFile(file("a.pdf", "application/pdf", 10), { accept: ".pdf" })).toBeNull();
    expect(inspectFile(file("a.pdf", "application/pdf", 10), { accept: "application/pdf" })).toBeNull();
    expect(inspectFile(file("a.png", "image/png", 10), { accept: "image/*" })).toBeNull();
    expect(inspectFile(file("a.exe", "application/x-msdownload", 10), { accept: ".pdf,image/*" })).toBe("typeNotAllowed");
  });

  it("reports type before size", () => {
    expect(inspectFile(file("a.exe", "", 30 * MB), { accept: ".pdf" })).toBe("typeNotAllowed");
  });

  it("accepts extension-less Android files by inferred MIME", () => {
    expect(inspectFile(file("IMG_0001", "image/jpeg", 10), { accept: ".jpg,.png" })).toBeNull();
  });

  it("accepts an extension-less jpeg when accept lists only .jpeg (any extension of the MIME counts)", () => {
    expect(inspectFile(file("IMG_1", "image/jpeg", 10), { accept: ".jpeg" })).toBeNull();
    expect(inspectFile(file("IMG_1", "image/jpg", 10), { accept: ".jpeg" })).toBeNull();
    expect(inspectFile(file("IMG_1", "image/jpeg", 10), { accept: ".png,.gif" })).toBe("typeNotAllowed");
  });

  it("does not let a MIME override an explicit different extension", () => {
    expect(inspectFile(file("photo.png", "image/jpeg", 10), { accept: ".jpeg" })).toBe("typeNotAllowed");
  });

  it("treats octet-stream with a known extension as that type", () => {
    expect(inspectFile(file("report.pdf", "application/octet-stream", 10), { accept: "application/pdf" })).toBeNull();
    expect(inspectFile(file("blob", "application/octet-stream", 10), { accept: "application/pdf" })).toBe("typeNotAllowed");
  });

  it("infers MIME from extension when the browser gives none", () => {
    expect(inspectFile(file("scan.pdf", "", 10), { accept: "application/pdf" })).toBeNull();
  });

  it("rejects when neither name nor MIME can be inferred", () => {
    expect(inspectFile(file("blob", "", 10), { accept: ".pdf" })).toBe("typeNotAllowed");
  });

  it("does not restrict type without accept", () => {
    expect(inspectFile(file("blob", "", 10))).toBeNull();
    expect(inspectFile(file("blob", "", 10), { accept: "  " })).toBeNull();
  });
});

describe("inferMimeType", () => {
  it("prefers the given type, lower-cased", () => {
    expect(inferMimeType("a.png", "Image/JPEG")).toBe("image/jpeg");
  });

  it("falls back to the extension", () => {
    expect(inferMimeType("A.PDF", "")).toBe("application/pdf");
    expect(inferMimeType("photo.jpeg")).toBe("image/jpeg");
    expect(inferMimeType("sheet.XLSX", undefined)).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  });

  it("treats an empty or octet-stream type as unknown and uses the extension", () => {
    expect(inferMimeType("report.pdf", "application/octet-stream")).toBe("application/pdf");
    expect(inferMimeType("report.PDF", " Application/Octet-Stream ")).toBe("application/pdf");
    expect(inferMimeType("noext", "application/octet-stream")).toBe("");
  });

  it("strips MIME parameters and normalizes image/jpg", () => {
    expect(inferMimeType("a.txt", "text/plain;charset=utf-8")).toBe("text/plain");
    expect(inferMimeType("a", "Text/Plain ; charset=UTF-8")).toBe("text/plain");
    expect(inferMimeType("a", "image/jpg")).toBe("image/jpeg");
  });

  it("returns an empty string when unknown", () => {
    expect(inferMimeType("noext", "")).toBe("");
    expect(inferMimeType("a.unknownext", "")).toBe("");
  });
});

describe("uploadFileName", () => {
  it("keeps names that already have an extension", () => {
    expect(uploadFileName({ name: "a.png", type: "image/jpeg" })).toBe("a.png");
  });

  it("appends the extension inferred from MIME", () => {
    expect(uploadFileName({ name: "IMG_0001", type: "image/jpeg" })).toBe("IMG_0001.jpg");
    expect(uploadFileName({ name: "doc", type: "application/x-zip-compressed" })).toBe("doc.zip");
    expect(uploadFileName({ name: "t", type: "TEXT/PLAIN" })).toBe("t.txt");
  });

  it("handles MIME parameters and the image/jpg alias", () => {
    expect(uploadFileName({ name: "IMG_123", type: "image/jpg" })).toBe("IMG_123.jpg");
    expect(uploadFileName({ name: "note", type: "text/plain;charset=utf-8" })).toBe("note.txt");
  });

  it("falls back to 'file' for empty names and leaves unknown types alone", () => {
    expect(uploadFileName({ name: "", type: "application/pdf" })).toBe("file.pdf");
    expect(uploadFileName({ name: "raw", type: "" })).toBe("raw");
    expect(uploadFileName({ name: "raw", type: "application/octet-stream" })).toBe("raw");
  });

  it("treats trailing or leading dots as no extension", () => {
    expect(extensionOf("name.")).toBe("");
    expect(extensionOf(".bashrc")).toBe("");
    expect(extensionOf("a.b.TXT")).toBe("txt");
  });

  it("supports image MIME types (jpeg/png/gif/webp/avif/svg+xml/bmp/heic) and only treats image extensions as existing in imageFileName", () => {
    expect(imageFileName({ name: "Invoice v1.2", type: "image/jpeg" })).toBe("Invoice v1.2.jpg");
    expect(imageFileName({ name: "photo.jpeg", type: "image/jpeg" })).toBe("photo.jpeg");
    expect(imageFileName({ name: "scan.png", type: "image/png" })).toBe("scan.png");
    expect(imageFileName({ name: "", type: "image/avif" })).toBe("image.avif");
    expect(imageFileName({ name: "", type: "image/svg+xml" })).toBe("image.svg");
    expect(imageFileName({ name: "", type: "image/bmp" })).toBe("image.bmp");
    expect(imageFileName({ name: "", type: "image/heic" })).toBe("image.heic");
    expect(imageFileName({ name: "", type: "image/webp" })).toBe("image.webp");
    expect(imageFileName({ name: "", type: "image/gif" })).toBe("image.gif");
    expect(inferMimeType("a.avif")).toBe("image/avif");
    expect(inferMimeType("a.svg")).toBe("image/svg+xml");
    expect(inferMimeType("a.bmp")).toBe("image/bmp");
  });
});

describe("acceptAttr / mimeTypesOf", () => {
  it("emits extensions with a dot and MIMEs together, deduplicated", () => {
    expect(acceptAttr(["pdf", ".PNG", " "], ["application/pdf", "image/png", "application/pdf"])).toBe(
      ".pdf,.png,application/pdf,image/png",
    );
    expect(acceptAttr([], [])).toBe("");
  });

  it("derives MIMEs for extensions", () => {
    expect(mimeTypesOf(["jpg", ".jpeg", "pdf"])).toEqual(["application/pdf", "image/jpeg"]);
    expect(mimeTypesOf(["zip"])).toEqual(["application/zip", "application/x-zip-compressed"]);
    expect(mimeTypesOf(["nope"])).toEqual([]);
  });

  it("composes with acceptAttr", () => {
    expect(acceptAttr(["pdf", "png"], mimeTypesOf(["pdf", "png"]))).toBe(".pdf,.png,application/pdf,image/png");
  });
});
