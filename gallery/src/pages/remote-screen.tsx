import { Button } from "@easy-enterprise/ui";
import { RemoteScreen, type RemoteKeyInput, type RemotePointerInput, type RemoteWheelInput } from "@easy-enterprise/ui/primitives/remote-screen";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * RemoteScreen 陈列页:没有真实远端,画面是一张内联 SVG(模拟网关浏览器里的滑块验证),
 * 右侧日志显示组件交给宿主的事件(坐标已换算到 1440×900 视口)。传输(WebSocket / CDP)由宿主负责。
 */

const VIEWPORT = { width: 1440, height: 900 };

const FRAME = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900"><rect width="1440" height="900" fill="#f4f5f7"/><rect x="420" y="250" width="600" height="400" rx="16" fill="#fff" stroke="#d0d4da"/><text x="720" y="330" font-size="34" text-anchor="middle" fill="#333" font-family="sans-serif">拖动滑块完成验证</text><rect x="480" y="440" width="480" height="64" rx="32" fill="#e6e9ee"/><circle cx="512" cy="472" r="30" fill="#3b6fd8"/></svg>`,
)}`;

type LogLine = { id: number; text: string };

function describe(input: RemotePointerInput | RemoteWheelInput | RemoteKeyInput): string {
  if ("kind" in input && "point" in input) return `${input.kind} (${Math.round(input.point.x)}, ${Math.round(input.point.y)}) button=${input.button ?? "none"}`;
  if ("deltaY" in input) return `wheel (${Math.round(input.point.x)}, ${Math.round(input.point.y)}) Δy=${input.deltaY}`;
  return `key ${input.kind} ${input.key}`;
}

function useLog() {
  const [lines, setLines] = useState<LogLine[]>([]);
  const push = (input: RemotePointerInput | RemoteWheelInput | RemoteKeyInput) =>
    setLines((previous) => [{ id: (previous[0]?.id ?? 0) + 1, text: describe(input) }, ...previous].slice(0, 12));
  return { lines, push };
}

export default function RemoteScreenPage() {
  const log = useLog();
  const [connected, setConnected] = useState(true);
  const overlay = connected ? undefined : (
    <div className="flex flex-col items-center gap-2">
      <p className="text-body text-ink">连接已断开：网关浏览器无响应。</p>
      <Button size="sm" onClick={() => setConnected(true)}>重新连接</Button>
    </div>
  );
  return (
    <div data-gallery-page="remote-screen" className="flex flex-col gap-8">
      <Demo title="远程画面" description="点击画面后可拖动、滚轮、键盘输入;移动约 30 次/秒节流,拖动时带按住的键;右键菜单不弹。">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <RemoteScreen frame={FRAME} viewport={VIEWPORT} label="网关浏览器画面" onPointer={log.push} onWheel={log.push} onKey={log.push} overlay={overlay} testId="gallery-remote-screen" />
          <div className="flex flex-col gap-2">
            <Button size="sm" onClick={() => setConnected((value) => !value)}>{connected ? "模拟断开" : "恢复连接"}</Button>
            <ol className="flex flex-col gap-1 font-mono text-caption tabular-nums text-ink-soft" aria-label="转发事件" data-test-id="gallery-remote-screen-log">
              {log.lines.map((line) => (
                <li key={line.id}>{line.text}</li>
              ))}
            </ol>
          </div>
        </div>
      </Demo>
      <Demo title="等待第一帧" description="还没有画面且没有状态浮层时显示「等待画面…」。">
        <div className="max-w-md">
          <RemoteScreen frame={null} viewport={VIEWPORT} testId="gallery-remote-screen-empty" />
        </div>
      </Demo>
    </div>
  );
}
