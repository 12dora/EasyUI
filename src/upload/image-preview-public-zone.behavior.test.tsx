// @vitest-environment happy-dom
/**
 * 用户风险:外网里大图预览仍给「下载」,文件绕过服务端外网限制落到个人设备;没挂外网 Provider 的宿主丢了下载。
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { resetSkeletonDelayMs, setSkeletonDelayMs } from "../primitives/skeleton-delay";
import { PublicZoneProvider } from "../public-zone/context";
import { ImagePreview, type ImagePreviewItem } from "./image-preview";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS: ImagePreviewItem[] = [{ src: "https://example.com/1.png", alt: "第一张" }];

let view: MountedView | null = null;
const query = (id: string) => document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);

beforeEach(async () => {
  setSkeletonDelayMs(0);
  await import("./image-preview-impl");
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  resetSkeletonDelayMs();
  document.body.innerHTML = "";
});

async function open(wrap: (node: ReactNode) => ReactNode) {
  view = await mount(wrap(<ImagePreview items={ITEMS} open current={0} onOpenChange={() => undefined} testId="pv" />));
  await settle(50);
}

describe("ImagePreview 外网模式", () => {
  it("外网:工具条照常(缩放 / 旋转),不画「下载」", async () => {
    await open((node) => <PublicZoneProvider zone="public">{node}</PublicZoneProvider>);
    expect(byTestId(document.body, "pv-zoom-in")).toBeTruthy();
    expect(byTestId(document.body, "pv-rotate")).toBeTruthy();
    expect(query("pv-download")).toBeNull();
  });

  it("没挂 Provider / 公司网络:「下载」照旧", async () => {
    await open((node) => node);
    expect(query("pv-download")).not.toBeNull();
    await view?.unmount();
    await open((node) => <PublicZoneProvider zone="internal">{node}</PublicZoneProvider>);
    expect(query("pv-download")).not.toBeNull();
  });
});
