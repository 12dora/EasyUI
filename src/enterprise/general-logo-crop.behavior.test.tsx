// @vitest-environment happy-dom
/**
 * 用户风险:管理员选了一张手机照片当 Logo,原图超过 128 KB 被直接拒收;
 * 或者裁剪框取消后仍写入了原图;裁出来的图超过后端上限,保存时才失败。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEnterpriseLabelCatalog } from "./label-catalog";
import { ENTERPRISE_LOGO_CROP_OUTPUT, ENTERPRISE_LOGO_MAX_BYTES, EnterpriseGeneralLogoControl } from "./general-logo-control";
import { byTestId, change, click, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import { settleUntil } from "../upload/image-crop-dialog-test-support";
import { FAKE_CROP_AREA } from "../upload/image-crop-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("react-easy-crop", async () => (await import("../upload/image-crop-test-support")).fakeCropperModule);

const cropToBlob = vi.fn();
vi.mock("../upload/crop-to-blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../upload/crop-to-blob")>()),
  cropToBlob: (...args: unknown[]) => cropToBlob(...args),
}));

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).generalSettings;
let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(true);
  cropToBlob.mockReset();
  cropToBlob.mockResolvedValue(new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }));
  URL.createObjectURL = vi.fn(() => "blob:logo");
  URL.revokeObjectURL = vi.fn();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function renderControl() {
  const onChange = vi.fn();
  const onReadPendingChange = vi.fn();
  const node = <EnterpriseGeneralLogoControl labels={labels} logoDataUrl={null} defaultLogoSrc={null} disabled={false} onChange={onChange} onReadPendingChange={onReadPendingChange} testId="logo" />;
  return { onChange, onReadPendingChange, node };
}

async function pick(file: File) {
  const input = byTestId(document.body, "logo-input") as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await change(input);
  await settle(20);
}

/** 裁剪舞台是 lazyPart 分包:裁剪框出现才算打开完成(条件等待,不靠固定时长)。 */
const logoCropReady = () => document.querySelector("[data-test-id='logo-crop-area']") !== null;

const photo = () => new File([new Uint8Array(ENTERPRISE_LOGO_MAX_BYTES * 4)], "photo.jpg", { type: "image/jpeg" });

describe("EnterpriseGeneralLogoControl 裁剪", () => {
  it("原图超过上限也进入裁剪(方形为初值,可切原图比例);确定后按后端上限编码并写入", async () => {
    const { onChange, node } = renderControl();
    view = await mount(node);
    const file = photo();
    await pick(file);
    await settleUntil(logoCropReady);
    expect(view.host.textContent).not.toContain(labels.logoTooLarge);
    expect(Number(byTestId(document.body, "logo-crop-area").getAttribute("data-aspect"))).toBe(1);
    expect(byTestId(document.body, "logo-crop-aspect")).toBeTruthy();

    await click(byTestId(document.body, "logo-crop-actions-submit"));
    await settleUntil(() => onChange.mock.calls.length > 0);
    expect(cropToBlob).toHaveBeenCalledWith(file, FAKE_CROP_AREA, 0, ENTERPRISE_LOGO_CROP_OUTPUT);
    expect(ENTERPRISE_LOGO_CROP_OUTPUT.maxBytes).toBe(ENTERPRISE_LOGO_MAX_BYTES);
    expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/webp;base64,/));
  });

  it("取消裁剪不写入,并交还 pending(Save 不再等)", async () => {
    const { onChange, onReadPendingChange, node } = renderControl();
    view = await mount(node);
    await pick(photo());
    await settleUntil(logoCropReady);
    // 裁剪期间 Save 要等:选中文件即 pending
    expect(onReadPendingChange).toHaveBeenLastCalledWith(true);
    await click(byTestId(document.body, "logo-crop-actions-cancel"));
    await settle(20);
    expect(onChange).not.toHaveBeenCalled();
    expect(cropToBlob).not.toHaveBeenCalled();
    expect(onReadPendingChange).toHaveBeenLastCalledWith(false);
  });

  it("确定后对话框随即 onClose,不能当成取消:读取照常完成并写入,读完才解除 pending", async () => {
    const { onChange, onReadPendingChange, node } = renderControl();
    view = await mount(node);
    await pick(photo());
    await settleUntil(logoCropReady);
    await click(byTestId(document.body, "logo-crop-actions-submit"));
    await settleUntil(() => onChange.mock.calls.length > 0);
    // 若 onClose 被当成取消,读取会被作废,onChange 不会到
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onReadPendingChange).toHaveBeenLastCalledWith(false);
  });

  it("不支持的格式不打开裁剪,直接报错", async () => {
    const { node } = renderControl();
    view = await mount(node);
    await pick(new File([new Uint8Array(8)], "logo.svg", { type: "image/svg+xml" }));
    expect(document.querySelector("[data-test-id='logo-crop']")).toBeNull();
    expect(view.host.textContent).toContain(labels.logoInvalid);
  });
});
