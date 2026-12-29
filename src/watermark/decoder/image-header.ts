/**
 * 不解码就读出图片尺寸(上传的图不可信:几 MB 的 PNG 可以是 30000×30000,全尺寸解码会撑爆标签页)。
 * 认 PNG(IHDR)、JPEG(SOFn,并按 EXIF 方向换算成转正后的宽高)、WebP(VP8 / VP8L / VP8X)、GIF;认不出返回 null。
 */
export interface ImageSize {
  width: number;
  height: number;
}

/** 读文件头前这么多字节(JPEG 的 SOF 可能排在大块 EXIF / 缩略图之后)。 */
export const IMAGE_HEADER_BYTES = 256 * 1024;

export function readImageSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length < 12) return null;
  if (isPng(bytes)) return pngSize(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpegSize(bytes);
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return webpSize(bytes);
  if (ascii(bytes, 0, 4) === "GIF8") return { width: le16(bytes, 6), height: le16(bytes, 8) };
  return null;
}

function isPng(b: Uint8Array): boolean {
  return b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && ascii(b, 12, 4) === "IHDR";
}

function pngSize(b: Uint8Array): ImageSize | null {
  return b.length >= 24 ? { width: be32(b, 16), height: be32(b, 20) } : null;
}

/** 逐段跳过 JPEG 标记,遇到 SOFn 读尺寸;途中记下 EXIF 方向。 */
function jpegSize(b: Uint8Array): ImageSize | null {
  let offset = 2;
  let orientation = 1;
  while (offset + 9 < b.length) {
    if (b[offset] !== 0xff) return null;
    const marker = b[offset + 1]!;
    const length = be16(b, offset + 2);
    if (marker === 0xe1 && ascii(b, offset + 4, 4) === "Exif") orientation = exifOrientation(b, offset + 10) ?? orientation;
    if (isStartOfFrame(marker)) return oriented({ width: be16(b, offset + 7), height: be16(b, offset + 5) }, orientation);
    offset += 2 + length;
  }
  return null;
}

/** SOF0–SOF15,不含 DHT(0xC4)/ JPG(0xC8)/ DAC(0xCC)。 */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
}

/** EXIF 方向 5–8 是转了 90°:宽高互换。 */
function oriented(size: ImageSize, orientation: number): ImageSize {
  return orientation >= 5 ? { width: size.height, height: size.width } : size;
}

/** TIFF 头(II / MM)→ IFD0 里 0x0112 的值。 */
function exifOrientation(b: Uint8Array, tiff: number): number | null {
  if (tiff + 8 > b.length) return null;
  const little = ascii(b, tiff, 2) === "II";
  const u16 = (at: number) => (little ? le16(b, at) : be16(b, at));
  const u32 = (at: number) => (little ? le16(b, at) + le16(b, at + 2) * 65536 : be32(b, at));
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > b.length) return null;
  const count = u16(ifd);
  for (let k = 0; k < count; k++) {
    const entry = ifd + 2 + k * 12;
    if (entry + 12 > b.length) return null;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return null;
}

function webpSize(b: Uint8Array): ImageSize | null {
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 " && b.length >= 30) return { width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff };
  if (chunk === "VP8L" && b.length >= 25 && b[20] === 0x2f) {
    const bits = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X" && b.length >= 30) return { width: le24(b, 24) + 1, height: le24(b, 27) + 1 };
  return null;
}

function ascii(b: Uint8Array, at: number, n: number): string {
  let out = "";
  for (let k = 0; k < n; k++) out += String.fromCharCode(b[at + k] ?? 0);
  return out;
}

function be16(b: Uint8Array, at: number): number {
  return ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
}

function be32(b: Uint8Array, at: number): number {
  return be16(b, at) * 65536 + be16(b, at + 2);
}

function le16(b: Uint8Array, at: number): number {
  return (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
}

function le24(b: Uint8Array, at: number): number {
  return le16(b, at) | ((b[at + 2] ?? 0) << 16);
}
