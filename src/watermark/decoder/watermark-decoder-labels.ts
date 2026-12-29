/**
 * WatermarkDecoder(管理员还原工具)的双语默认文案(纯数据)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../../label-locale";

export interface WatermarkDecoderLabels {
  /** 上传区主文案 / 说明。 */
  drop: string;
  dropHint: string;
  /** 已有图片时上传区的文案。 */
  replace: string;
  /** 解码进行中。 */
  decoding: string;
  /** 查询账号中。 */
  resolving: string;
  /** 视图页签条的读屏名与三个页签。 */
  views: string;
  original: string;
  enhanced: string;
  folded: string;
  /** 四角矫正入口、全屏层说明与操作。 */
  corners: string;
  cornersHint: string;
  /** 键盘放点说明(四角层图片区的描述)。 */
  cornersKeyboardHint: string;
  undo: string;
  cancel: string;
  /** 结果区标题与各项。 */
  result: string;
  user: string;
  account: string;
  employeeNumber: string;
  email: string;
  status: string;
  active: string;
  inactive: string;
  time: string;
  site: string;
  /** HMAC 校验未通过(结果区顶部的警示)。 */
  invalid: string;
  /** 截图来自其他站点;`{site}` 换成站点号。 */
  otherSite: string;
  /** 解出编码但没有对应账号。 */
  unknownUser: string;
  /** 没解出水印:按失败原因(`DecodeErrorCode`)给标题与建议。 */
  notFound: string;
  notFoundHint: string;
  /** 图像过小(`too_small`)。 */
  tooSmall: string;
  tooSmallHint: string;
  /** 找到水印但校验未过(`crc`)。 */
  damaged: string;
  /** 文件与过程错误。 */
  typeNotAllowed: string;
  /** `{size}` 换成上限(如 20 MB)。 */
  tooLarge: string;
  /** 文件头声明的像素数过大(不解码就拒收)。 */
  imageTooLarge: string;
  readFailed: string;
  decodeFailed: string;
  /** 解码超时(已终止后台计算)。 */
  timeout: string;
  resolveFailed: string;
  /** 服务端拒绝这串数字(4xx),不提供重试。 */
  resolveRejected: string;
  retry: string;
}

const zhCN = {
  drop: "拖入截图，或点击选择",
  dropHint: "支持 PNG、JPEG、WebP，尽量使用原图",
  replace: "更换图片",
  decoding: "正在还原",
  resolving: "正在查询账号",
  views: "查看方式",
  original: "原图",
  enhanced: "增强",
  folded: "折叠砖",
  corners: "四角矫正",
  cornersHint: "依次点击屏幕的左上、右上、右下、左下角",
  cornersKeyboardHint: "键盘：方向键移动十字准星，Shift + 方向键大步移动，Enter 或空格放点",
  undo: "撤销",
  cancel: "取消",
  result: "还原结果",
  user: "用户",
  account: "账号",
  employeeNumber: "工号",
  email: "邮箱",
  status: "状态",
  active: "正常",
  inactive: "已停用",
  time: "时间",
  site: "站点",
  invalid: "校验未通过（可能被篡改或密钥已更换）",
  otherSite: "该截图来自其他站点（站点 {site}）",
  unknownUser: "未找到对应账号",
  notFound: "未检测到水印",
  notFoundHint: "换一张更清晰的原图；手机拍屏请用四角矫正",
  tooSmall: "图像过小",
  tooSmallHint: "请使用完整尺寸的截图或照片",
  damaged: "水印受损，无法还原",
  typeNotAllowed: "请选择图片文件",
  tooLarge: "图片超过 {size} 上限",
  imageTooLarge: "图片过大",
  readFailed: "无法读取这张图片",
  decodeFailed: "还原失败",
  timeout: "还原超时，请换一张更小的图片",
  resolveFailed: "查询账号失败",
  resolveRejected: "编码无效，无法查询账号",
  retry: "重试",
} satisfies WatermarkDecoderLabels;

const en = {
  drop: "Drop a screenshot here, or click to choose",
  dropHint: "PNG, JPEG or WebP. Use the original file when possible.",
  replace: "Replace image",
  decoding: "Decoding",
  resolving: "Looking up account",
  views: "Views",
  original: "Original",
  enhanced: "Enhanced",
  folded: "Folded tile",
  corners: "Fix perspective",
  cornersHint: "Click the screen corners: top-left, top-right, bottom-right, bottom-left",
  cornersKeyboardHint: "Keyboard: arrow keys move the crosshair, Shift + arrow moves faster, Enter or Space places a point",
  undo: "Undo",
  cancel: "Cancel",
  result: "Result",
  user: "User",
  account: "Account",
  employeeNumber: "Employee no.",
  email: "Email",
  status: "Status",
  active: "Active",
  inactive: "Deactivated",
  time: "Time",
  site: "Site",
  invalid: "Verification failed (tampered or key rotated)",
  otherSite: "This screenshot is from another site (site {site})",
  unknownUser: "No matching account",
  notFound: "No watermark detected",
  notFoundHint: "Try a clearer original. For phone photos, fix the perspective first.",
  tooSmall: "Image too small",
  tooSmallHint: "Use the full-size screenshot or photo.",
  damaged: "Watermark damaged and cannot be restored",
  typeNotAllowed: "Choose an image file",
  tooLarge: "The image is larger than {size}",
  imageTooLarge: "The image is too large",
  readFailed: "This image could not be read",
  decodeFailed: "Decoding failed",
  timeout: "Decoding timed out. Try a smaller image.",
  resolveFailed: "Account lookup failed",
  resolveRejected: "Invalid code. The account cannot be looked up.",
  retry: "Retry",
} satisfies WatermarkDecoderLabels;

export const WATERMARK_DECODER_LABEL_CATALOG: BilingualLabels<WatermarkDecoderLabels> = { name: "watermarkDecoder", "zh-CN": zhCN, en };
