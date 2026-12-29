/**
 * AttachmentField 的双语默认文案(纯数据, 服务端也可 import)。
 * `AttachmentField` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";
import type { AttachmentFieldLabels } from "./attachment-field";

export const ATTACHMENT_FIELD_LABEL_CATALOG: BilingualLabels<AttachmentFieldLabels> = {
  name: "attachmentField",
  "zh-CN": {
    add: "添加附件",
    remove: "删除",
    cancel: "取消上传",
    retry: "重试",
    uploading: "上传中",
    processing: "处理中",
    failed: "上传失败",
    tooLarge: (maxText) => `单个文件不超过 ${maxText}`,
    tooMany: (max) => `最多 ${max} 个附件`,
    typeNotAllowed: "不支持该文件类型",
    emptyFile: "不能上传空文件",
    noAttachments: "无附件",
  },
  en: {
    add: "Add attachment",
    remove: "Delete",
    cancel: "Cancel upload",
    retry: "Retry",
    uploading: "Uploading",
    processing: "Processing",
    failed: "Upload failed",
    tooLarge: (maxText) => `Each file must be ${maxText} or smaller`,
    tooMany: (max) => `Up to ${max} attachments`,
    typeNotAllowed: "File type not supported",
    emptyFile: "Empty files cannot be uploaded",
    noAttachments: "No attachments",
  },
};
