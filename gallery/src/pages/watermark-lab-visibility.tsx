"use client";

import { DescriptionList } from "@easy-enterprise/ui";
import { useEffect, useState } from "react";

// 可见性度量(S-CIELAB)只给陈列站 / 门禁用,不是公共 API(也不进还原工具的分包):从源码路径直接引入。
import { PX_PER_DEGREE, styleVisibility, VISIBILITY_GATE, visibilityFailures, type Visibility } from "../../../src/watermark/codec/visibility";

import { labCodecStyle, type LabConfig } from "./watermark-lab-parts";

/*
 * 实时可见性:用当前编码参数画出真实的砖,叠在页面底色上(浅色白、深色 #141414),算 S-CIELAB(40 CSS px / 度,约 60 cm、96 dpi)。
 * 数字与门禁测试(codec/visibility.test.ts)同一套算法;参数一改重算(主线程 ≈ 1 秒,去抖)。
 */

const BACKGROUND = { light: [255, 255, 255], dark: [20, 20, 20] } as const;
const DEBOUNCE_MS = 250;

interface Reading {
  visibility: Visibility;
  failures: string[];
}

function useVisibility(config: LabConfig): Reading | null {
  const [reading, setReading] = useState<Reading | null>(null);
  const { theme, amplitude, band, cellPx } = config;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const visibility = styleVisibility({ style: labCodecStyle({ amplitude, band, cellPx }), scheme: theme, background: BACKGROUND[theme], pxPerDegree: PX_PER_DEGREE.desktop });
      setReading({ visibility, failures: visibilityFailures(visibility) });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [theme, amplitude, band, cellPx]);
  return reading;
}

export function LabVisibility({ config }: { config: LabConfig }) {
  const reading = useVisibility(config);
  if (!reading) return <p className="text-caption text-ink-faint" data-test-id="watermark-lab-visibility-pending">计算中…</p>;
  const { visibility: v, failures } = reading;
  const items = [
    { key: "db", label: `平均 Δb*(色偏,门禁 ≤ ${VISIBILITY_GATE.tint})`, value: v.meanB.toFixed(3) },
    { key: "da", label: "平均 Δa*", value: v.meanA.toFixed(3) },
    { key: "dl", label: `平均 ΔL*(基座,门禁 ≤ ${VISIBILITY_GATE.lightness})`, value: v.meanL.toFixed(3) },
    { key: "p99", label: `ΔE P99(门禁 ≤ ${VISIBILITY_GATE.p99})`, value: v.p99.toFixed(3) },
    { key: "max", label: `ΔE 最大(门禁 ≤ ${VISIBILITY_GATE.max})`, value: v.max.toFixed(3) },
    { key: "verdict", label: "结论", value: failures.length === 0 ? "过门禁" : `超出:${failures.join(";")}` },
  ];
  return (
    <div
      data-test-id="watermark-lab-visibility"
      data-mean-db={v.meanB.toFixed(4)}
      data-mean-da={v.meanA.toFixed(4)}
      data-mean-dl={v.meanL.toFixed(4)}
      data-p99={v.p99.toFixed(4)}
      data-max={v.max.toFixed(4)}
      data-pass={failures.length === 0 ? "true" : "false"}
    >
      <DescriptionList layout="pairs" items={items} />
    </div>
  );
}
