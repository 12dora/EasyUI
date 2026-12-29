// 行为测试的共用夹具:可手动结算的请求与探针组件。
import { act, useEffect } from "react";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { clearAsyncDataCache } from "./async-data-cache";
import { useAsyncData, type AsyncData, type AsyncDataOptions } from "./use-async-data";

export interface Call {
  signal: AbortSignal;
  resolve: (value: string) => void;
  reject: (cause: unknown) => void;
}

/** 每次调用记一条可手动结算的请求。 */
export function controlled() {
  const calls: Call[] = [];
  const load = (signal: AbortSignal) =>
    new Promise<string>((resolve, reject) => {
      calls.push({ signal, resolve, reject });
    });
  return { load, calls };
}

export async function flush(action: () => void): Promise<void> {
  await act(async () => {
    action();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

export const resolveCall = (call: Call | undefined, value: string) => flush(() => call?.resolve(value));
export const rejectCall = (call: Call | undefined, cause: unknown) => flush(() => call?.reject(cause));

let latest: AsyncData<string> | null = null;

export function state(): AsyncData<string> {
  if (!latest) throw new Error("probe not mounted");
  return latest;
}

export interface ProbeProps {
  load: (signal: AbortSignal) => Promise<string>;
  enabled?: boolean;
  options?: AsyncDataOptions<string>;
}

function Probe({ load, enabled, options }: ProbeProps) {
  const result = useAsyncData(load, enabled, options);
  useEffect(() => {
    latest = result;
  });
  return <div data-part="probe" data-test-id="probe" data-value={result.data ?? ""} />;
}

let view: MountedView | null = null;

export async function show(props: ProbeProps): Promise<void> {
  if (view) await view.rerender(<Probe {...props} />);
  else view = await mount(<Probe {...props} />);
}

/** 每个用例结束时调用:卸载探针并清空模块缓存。 */
export async function teardown(): Promise<void> {
  await view?.unmount();
  view = null;
  latest = null;
  clearAsyncDataCache({ refetch: false });
}

/** 个别用例需要自己卸载探针(测试卸载时的中止)。 */
export async function unmountProbe(): Promise<void> {
  await view?.unmount();
  view = null;
}

/** 个别用例需要挂自己的组件(与探针共用卸载)。 */
export async function mountOwn(node: Parameters<typeof mount>[0]): Promise<MountedView> {
  await view?.unmount();
  view = await mount(node);
  return view;
}

