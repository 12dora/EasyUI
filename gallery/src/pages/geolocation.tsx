"use client";

import { Button, useGeolocation, type GeolocationFailure } from "@easy-enterprise/ui";

import { Demo } from "../demo";

/* useGeolocation 陈列页:先粗定位再精定位;失败原因由宿主映射成文案(库不带文案)。 */

const FAILURE_COPY: Record<GeolocationFailure, string> = {
  denied: "未授权定位权限",
  timeout: "定位超时",
  unavailable: "无法获取位置",
};

const PHASE_COPY = { idle: "未定位", locating: "定位中", refining: "精确定位中", done: "已定位", failed: "定位失败" } as const;

export default function GeolocationPage() {
  const geo = useGeolocation();
  const busy = geo.phase === "locating" || geo.phase === "refining";
  return (
    <div data-gallery-page="geolocation" className="flex flex-col gap-8">
      <Demo
        title="定位"
        description="先快速粗定位，再用高精度定位结果自动优化。"
      >
        <div className="flex flex-col gap-3 text-body" data-test-id="geolocation-demo">
          <div className="flex items-center gap-2">
            <Button size="sm" busy={busy} onClick={geo.locate} testId="geolocation-locate">
              获取位置
            </Button>
            <Button size="sm" variant="outline" onClick={geo.reset} testId="geolocation-reset">
              重置
            </Button>
          </div>
          <div data-test-id="geolocation-phase">状态:{PHASE_COPY[geo.phase]}</div>
          {geo.location ? (
            <div className="tabular-nums" data-test-id="geolocation-fix">
              {geo.location.latitude.toFixed(5)}, {geo.location.longitude.toFixed(5)}(精度 ±{geo.location.accuracyM} 米)
            </div>
          ) : null}
          {geo.failure ? (
            <div className="text-signal-ink" data-test-id="geolocation-failure">
              {FAILURE_COPY[geo.failure]}
            </div>
          ) : null}
        </div>
      </Demo>
    </div>
  );
}
