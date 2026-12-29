// @vitest-environment happy-dom
/**
 * 用户风险:水合时客户端先画缓存、服务端标记却是加载态,造成水合不一致;
 * 而客户端导航(非水合)的首帧又必须立即画缓存,不能多闪一帧加载态。
 */
import { act, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { asyncDataGeneration, clearAsyncDataCache, writeAsyncData } from "./async-data-cache";
import { useAsyncData } from "./use-async-data";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "/t/hydration";
const never = () => new Promise<string>(() => undefined);

interface Frame {
  data: string | null;
  loading: boolean;
}

const frames: Frame[] = [];

function Probe() {
  const result = useAsyncData(never, true, { key: KEY });
  useEffect(() => {
    frames.push({ data: result.data, loading: result.loading });
  });
  return <div data-part="probe" data-test-id="probe" data-loading={String(result.loading)} data-value={result.data ?? ""} />;
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  frames.length = 0;
  clearAsyncDataCache({ refetch: false });
  document.body.innerHTML = "";
});

function seedCache(): void {
  writeAsyncData(KEY, "cached", asyncDataGeneration(KEY));
}

describe("useAsyncData 水合", () => {
  it("客户端导航(非水合):首次渲染就画缓存", async () => {
    seedCache();
    view = await mount(<Probe />);
    expect(frames[0]).toEqual({ data: "cached", loading: false });
  });

  it("服务端渲染不读模块缓存,始终是加载态", () => {
    seedCache();
    const html = renderToString(<Probe />);
    expect(html).toContain('data-loading="true"');
    expect(html).not.toContain("cached");
  });

  it("水合期从加载态起步与服务端一致,水合完成后补上缓存", async () => {
    const html = renderToString(<Probe />);
    seedCache();
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      root = hydrateRoot(host, <Probe />, { onRecoverableError: (error) => errors.push(error) });
    });
    expect(errors).toEqual([]);
    expect(frames[0]).toEqual({ data: null, loading: true });
    expect(host.querySelector('[data-test-id="probe"]')?.getAttribute("data-value")).toBe("cached");
    await act(async () => (root as ReturnType<typeof hydrateRoot> | null)?.unmount());
    host.remove();
  });
});
