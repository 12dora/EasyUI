/**
 * 与后端平台框架 EasyFrame 的水印载荷契约对拍的 5 组向量(只抄数据,不跨仓 import)。
 * `digits24` 末 4 位是服务端 HMAC(测试密钥),浏览器只拆不验。
 */
export interface PayloadVector {
  version: number;
  siteId: number;
  wmId: number;
  minute: number;
  digits20: string;
  digits24: string;
}

export const PAYLOAD_VECTORS: readonly PayloadVector[] = [
  { version: 1, siteId: 0, wmId: 1, minute: 0, digits20: "04611686018494496768", digits24: "046116860184944967682279" },
  { version: 1, siteId: 0, wmId: 42, minute: 123456, digits20: "04611686021246083648", digits24: "046116860212460836489249" },
  { version: 1, siteId: 7, wmId: 1000, minute: 1, digits20: "05116089243801747457", digits24: "051160892438017474571779" },
  { version: 1, siteId: 12, wmId: 99999, minute: 500000, digits20: "05476383857702314272", digits24: "054763838577023142723667" },
  { version: 1, siteId: 63, wmId: 1073741823, minute: 67108863, digits20: "09223372036854775807", digits24: "092233720368547758070265" },
];
