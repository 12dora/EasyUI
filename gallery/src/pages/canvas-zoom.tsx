"use client";

import { useRef } from "react";

import { Button } from "@easy-enterprise/ui/primitives/button";
import { CanvasZoomBar, CanvasZoomViewport, useCanvasZoom } from "@easy-enterprise/ui/primitives/canvas-zoom";
import { Card } from "@easy-enterprise/ui/primitives/card";
import { CardBody } from "@easy-enterprise/ui/primitives/card-body";

import { Demo } from "../demo";

interface RoomBox {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly area: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly accent?: boolean;
}

/** 虚构的办公楼层平面图,用于演示 CanvasZoom 独立于流程图工作。 */
const FLOOR_ROOMS: readonly RoomBox[] = [
  { id: "west-meeting", name: "西区会议室", code: "W-101", area: "48 ㎡", left: 32, top: 32, width: 240, height: 150, accent: true },
  { id: "reception", name: "前厅接待区", code: "C-102", area: "64 ㎡", left: 304, top: 32, width: 260, height: 150 },
  { id: "open-office-north", name: "北区办公区", code: "N-103", area: "120 ㎡", left: 596, top: 32, width: 340, height: 150 },
  { id: "east-archive", name: "东区资料室", code: "E-104", area: "42 ㎡", left: 968, top: 32, width: 240, height: 150, accent: true },
  { id: "print-room", name: "打印间", code: "W-105", area: "24 ㎡", left: 32, top: 246, width: 180, height: 140 },
  { id: "open-office-south", name: "南区办公区", code: "S-106", area: "148 ㎡", left: 244, top: 246, width: 420, height: 140 },
  { id: "pantry", name: "茶水间", code: "S-107", area: "32 ㎡", left: 696, top: 246, width: 220, height: 140 },
  { id: "power-room", name: "配电间", code: "E-108", area: "28 ㎡", left: 948, top: 246, width: 260, height: 140 },
  { id: "training", name: "培训室", code: "S-109", area: "86 ㎡", left: 32, top: 420, width: 380, height: 148 },
  { id: "equipment", name: "设备存放室", code: "S-110", area: "54 ㎡", left: 444, top: 420, width: 320, height: 148 },
  { id: "service-desk", name: "运维值班室", code: "E-111", area: "46 ㎡", left: 796, top: 420, width: 412, height: 148 },
];

export default function CanvasZoomPage() {
  const zoom = useCanvasZoom();
  const roomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const revealRoom = (roomId: string) => {
    const target = roomRefs.current[roomId];
    if (target) zoom.reveal(target);
  };

  return (
    <div data-gallery-page="canvas-zoom" className="flex flex-col gap-8">
      <Demo
        title="楼层平面图"
        description="按住 Ctrl 滚动滚轮也可缩放。"
        testId="canvas-zoom-demo"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => revealRoom("west-meeting")} testId="canvas-zoom-reveal-west">
              定位西区会议室
            </Button>
            <Button variant="outline" size="sm" onClick={() => revealRoom("east-archive")} testId="canvas-zoom-reveal-east">
              定位东区资料室
            </Button>
            <Button variant="outline" size="sm" onClick={() => revealRoom("service-desk")} testId="canvas-zoom-reveal-desk">
              定位运维值班室
            </Button>
          </div>

          <div className="relative h-[420px] w-full overflow-hidden rounded-lg border border-hairline bg-paper-deep">
            <CanvasZoomViewport zoom={zoom} testId="canvas-zoom-viewport">
              <div
                className="relative h-[600px] w-[1240px] bg-paper-subtle"
                data-test-id="canvas-zoom-plan"
                role="img"
                aria-label="办公区平面图"
              >
                <div
                  aria-hidden="true"
                  className="absolute right-8 left-8 flex h-9 items-center justify-center border border-dashed border-hairline text-caption text-ink-faint"
                  style={{ top: 196 }}
                >
                  主走廊
                </div>

                {FLOOR_ROOMS.map((room) => (
                  <div
                    key={room.id}
                    ref={(node) => {
                      roomRefs.current[room.id] = node;
                    }}
                    data-test-id={`canvas-zoom-room-${room.id}`}
                    className="absolute"
                    style={{ left: room.left, top: room.top, width: room.width, height: room.height }}
                  >
                    <Card
                      size="sm"
                      className={`h-full ${room.accent ? "border-action" : ""}`}
                    >
                      <CardBody className="flex h-full flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-body font-medium text-ink">{room.name}</span>
                          <span className="text-caption tabular-nums text-ink-faint">{room.code}</span>
                        </div>
                        <span className="text-caption tabular-nums text-ink-soft">{room.area}</span>
                      </CardBody>
                    </Card>
                  </div>
                ))}
              </div>
            </CanvasZoomViewport>

            <CanvasZoomBar zoom={zoom} className="absolute right-3 bottom-3" testId="canvas-zoom-bar" />
          </div>
        </div>
      </Demo>
    </div>
  );
}
