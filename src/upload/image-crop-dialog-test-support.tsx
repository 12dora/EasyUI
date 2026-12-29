/**
 * ImageCropDialog 行为测试共用夹具:打开对话框、查舞台 / 提交按钮、派发 Esc。
 * 只给测试用,不进任何导出入口。
 */
import { vi } from "vitest";

import { byTestId, settle } from "../enterprise/behavior-test-utils";
import { ImageCropDialog, type ImageCropDialogProps } from "./image-crop-dialog";

export function renderCropDialog(overrides: Partial<ImageCropDialogProps> = {}) {
  const props: ImageCropDialogProps = { open: true, image: cropDialogFile, onClose: vi.fn(), onCropped: vi.fn(), testId: "crop", ...overrides };
  return { props, node: <ImageCropDialog {...props} /> };
}

export const cropDialogFile = new File([new Uint8Array([1, 2, 3])], "cover.png", { type: "image/png" });

export const cropArea = () => byTestId(document.body, "crop-area");
export const cropSubmit = () => byTestId(document.body, "crop-actions-submit");

export async function pressCropEscape() {
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle(10);
}

/** 条件等待(不靠固定时长):每轮在 act 里让出一次,直到 `ready` 成立;超时抛错,不让用例静默卡住。 */
export async function settleUntil(ready: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!ready()) {
    if (Date.now() > deadline) throw new Error("settleUntil: condition not met in time");
    await settle(5);
  }
  await settle(0);
}

/** 舞台是 lazyPart 分包:裁剪框出现 = 占位已被真正的舞台换掉。 */
export const cropStageReady = () => document.querySelector("[data-test-id='crop-area']") !== null;

/** 解码失败态:占位带 role=alert 的提示。 */
export const cropStageFailed = () => document.querySelector("[data-test-id='crop-stage-placeholder'][role='alert']") !== null;
