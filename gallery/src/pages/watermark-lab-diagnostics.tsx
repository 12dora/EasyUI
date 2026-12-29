"use client";

import { DescriptionList, InlineNotice } from "@easy-enterprise/ui";
import type { CodecStyle } from "@easy-enterprise/ui/watermark";
import { useRef, useState } from "react";

import { decodeVariant, type LabDecodeOutcome } from "./watermark-lab-parts";

/* 实验室诊断:选一张截图,在主线程解码并列出模板格矢量 / 命中谐波线数 / 同步得分。诊断只在这里显示,还原工具对用户只给一句失败原因。 */

type Lattice = NonNullable<LabDecodeOutcome["lattice"]>;

function vectorText(vector: Lattice["v1"]): string {
  const length = Math.hypot(vector.x, vector.y);
  const angle = (Math.atan2(vector.y, vector.x) * 180) / Math.PI;
  return `${length.toFixed(2)} px @ ${angle.toFixed(1)}°`;
}

function diagnosticItems(outcome: LabDecodeOutcome) {
  const { lattice } = outcome;
  return [
    { key: "result", label: "结果", value: outcome.ok ? (outcome.digits ?? "") : `未解出(${outcome.error ?? "-"})` },
    { key: "size", label: "尺寸", value: `${outcome.width} × ${outcome.height}` },
    { key: "lattice-v1", label: "砖边向量 v1", value: lattice ? vectorText(lattice.v1) : "-" },
    { key: "lattice-v2", label: "砖边向量 v2", value: lattice ? vectorText(lattice.v2) : "-" },
    { key: "lattice-score", label: "命中谐波线", value: lattice ? String(lattice.score) : "-" },
    { key: "sync", label: "同步得分", value: outcome.syncScore.toFixed(2) },
    { key: "ms", label: "耗时", value: `${outcome.ms} ms` },
  ];
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

const DIAGNOSTICS_MAX_BYTES = 20 * 1024 * 1024;

export function LabDiagnostics({ style }: { style?: CodecStyle }) {
  const [outcome, setOutcome] = useState<LabDecodeOutcome | null>(null);
  const [failed, setFailed] = useState(false);
  const token = useRef(0);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    const mine = ++token.current;
    setFailed(false);
    // 诊断在主线程同步解码:超过上限的文件不读(还原工具另有文件头尺寸检查与 Worker 超时)
    if (file.size > DIAGNOSTICS_MAX_BYTES) {
      setFailed(true);
      return;
    }
    try {
      const next = await decodeVariant({ dataUrl: await readAsDataUrl(file), maxEdge: 2048, style });
      if (mine === token.current) setOutcome(next);
    } catch {
      if (mine === token.current) setFailed(true);
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <input type="file" accept="image/*" aria-label="选择截图" onChange={(event) => void pick(event.target.files?.[0])} data-test-id="watermark-lab-diagnostics-input" />
      {failed ? <InlineNotice tone="error" message="无法读取这张图片" testId="watermark-lab-diagnostics-error" /> : null}
      {outcome ? <DescriptionList layout="pairs" items={diagnosticItems(outcome)} testId="watermark-lab-diagnostics" /> : null}
    </div>
  );
}
