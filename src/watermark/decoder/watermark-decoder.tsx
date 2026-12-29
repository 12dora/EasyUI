"use client";

import { useState, type KeyboardEvent } from "react";

import { useAppClock } from "../../clock";
import type { UiLocale } from "../../label-locale";
import { DEFAULT_ATTACHMENT_MAX_BYTES, formatAttachmentSize } from "../../primitives/attachment-field-utils";
import { Button } from "../../primitives/button";
import { InlineNotice } from "../../primitives/inline-notice";
import { partId as part } from "../../primitives/test-id";
import { useAttachmentDrop } from "../../primitives/use-attachment-drop";
import { useNativeFilePicker } from "../../primitives/use-native-file-picker";
import { useDefaultLabels } from "../../use-default-labels";
import { CornerPicker } from "./corner-picker";
import { DecoderResult } from "./decoder-result";
import { DecoderViews } from "./decoder-views";
import type { WatermarkResolution } from "./types";
import { useWatermarkDecode, type DecodeSource, type WatermarkDecodeControls, type WatermarkDecodeState } from "./use-watermark-decode";
import { useWatermarkResolve, type WatermarkResolveState } from "./use-watermark-resolve";
import { WATERMARK_DECODER_LABEL_CATALOG, type WatermarkDecoderLabels } from "./watermark-decoder-labels";

export interface WatermarkDecoderProps {
  /**
   * 解出数字串后查账号:宿主转发到 `POST /api/v1/app-settings/watermark/resolve { digits }`。
   * 浏览器没有站点密钥,HMAC 一律由服务端校验(`valid`)。
   */
  resolve: (digits: string) => Promise<WatermarkResolution>;
  /** 时间显示的时区;缺省 `AppClockProvider` 的业务时区。 */
  timeZone?: string;
  /** 截图大小上限(字节);缺省 20 MiB(与附件一致)。 */
  maxBytes?: number;
  labels?: Partial<WatermarkDecoderLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

/**
 * 管理员还原工具:上传 / 拖入截图 → Web Worker 解隐水印 → 宿主 `resolve` 查账号,显示用户与时间。
 * 视图页签:原图(或矫正后)/ 增强(高通 × 权重拉伸图)/ 折叠砖;手机拍屏用「四角矫正」后再解。
 * testId:`-drop` / `-input` / `-busy` / `-error` / `-corners`(入口)/ `-corner-picker`(全屏层)/ `-views` / `-result`。
 * 根节点 `data-decode-path="worker" | "main"`:最近一次解码实际走的路径(测试据此断言 Worker 没有静默回退)。
 */
export function WatermarkDecoder({ resolve, timeZone, maxBytes, labels, locale, className, testId }: WatermarkDecoderProps) {
  const text = useDefaultLabels(WATERMARK_DECODER_LABEL_CATALOG, labels, locale);
  const clock = useAppClock();
  const decode = useWatermarkDecode(maxBytes);
  const resolution = useWatermarkResolve(decodedDigits(decode.state), resolve);
  const { state } = decode;
  return (
    <div className={`flex min-w-0 flex-col gap-4 ${className ?? ""}`.trim()} aria-busy={state.busy || undefined} data-decode-path={state.path ?? undefined} data-test-id={testId}>
      <div className="flex min-w-0 flex-col gap-1">
        <DropZone hasImage={state.source !== null} onFile={decode.pickFile} labels={text} testId={testId} />
        <p role="status" className="min-h-4 text-caption text-ink-faint" data-test-id={part(testId, "busy")}>
          {state.busy ? text.decoding : null}
        </p>
      </div>
      {state.error ? <InlineNotice tone="error" message={errorMessage(state.error, text, maxBytes)} testId={part(testId, "error")} /> : null}
      {state.source ? (
        <DecoderBody
          source={state.source}
          decode={decode}
          resolution={resolution}
          timeZone={timeZone ?? clock.timeZone}
          labels={text}
          testId={testId}
        />
      ) : null}
    </div>
  );
}

function errorMessage(error: NonNullable<WatermarkDecodeState["error"]>, labels: WatermarkDecoderLabels, maxBytes?: number): string {
  if (error !== "tooLarge") return labels[error];
  return labels.tooLarge.replace("{size}", formatAttachmentSize(maxBytes ?? DEFAULT_ATTACHMENT_MAX_BYTES));
}

function decodedDigits(state: WatermarkDecodeState): string | null {
  return state.result?.ok ? (state.result.digits ?? null) : null;
}

interface DecoderBodyProps {
  source: DecodeSource;
  decode: WatermarkDecodeControls;
  resolution: WatermarkResolveState;
  timeZone: string;
  labels: WatermarkDecoderLabels;
  testId?: string;
}

/** 有图之后:视图 + 四角矫正入口 | 结果;四角矫正全屏层。 */
function DecoderBody({ source, decode, resolution, timeZone, labels, testId }: DecoderBodyProps) {
  const [picking, setPicking] = useState(false);
  const { state, rectify } = decode;
  return (
    <div className="grid min-w-0 gap-4 ws-lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <DecoderViews
          key={source.url}
          sourceUrl={source.url}
          decoded={state.rectified ?? source.decodePixels}
          rectified={state.rectified !== null}
          result={state.result}
          labels={labels}
          testId={part(testId, "views")}
        />
        <div>
          <Button variant="outline" size="sm" onClick={() => setPicking(true)} testId={part(testId, "corners")}>
            {labels.corners}
          </Button>
        </div>
      </div>
      {state.result ? <DecoderResult result={state.result} resolution={resolution} timeZone={timeZone} labels={labels} testId={part(testId, "result")} /> : null}
      {picking ? (
        <CornerPicker
          pixels={source.pixels}
          labels={labels}
          onCancel={() => setPicking(false)}
          onDone={(corners) => {
            setPicking(false);
            rectify(corners);
          }}
          testId={part(testId, "corner-picker")}
        />
      ) : null}
    </div>
  );
}

interface DropZoneProps {
  hasImage: boolean;
  onFile: (file: File) => void;
  labels: WatermarkDecoderLabels;
  testId?: string;
}

/** 上传区:点击 / Enter / 空格打开选择器,支持拖放;解码中换图会中止上一轮。 */
function DropZone({ hasImage, onFile, labels, testId }: DropZoneProps) {
  const take = (files: File[]) => {
    const file = files[0];
    if (file) onFile(file);
  };
  const picker = useNativeFilePicker({ accept: "image/*", onPicked: take });
  const drop = useAttachmentDrop(true, take);
  // 同原生按钮:Enter 按下即开,空格松开才开(按下只阻止页面滚动)。
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === " ") event.preventDefault();
    if (event.key !== "Enter") return;
    event.preventDefault();
    picker.open();
  };
  const onKeyUp = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== " ") return;
    event.preventDefault();
    picker.open();
  };
  const border = drop.over ? "border-ink/40 bg-paper-soft" : "border-hairline bg-paper hover:border-ink/25";
  // file input 放在可点区域外面:input.click() 冒泡回 div 会再调一次 open()。
  return (
    <>
    <input {...picker.inputProps} data-test-id={part(testId, "input")} />
    <div
      role="button"
      tabIndex={0}
      onClick={picker.open}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      {...drop.handlers}
      className={`relative flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45 ${hasImage ? "py-3" : "py-10"} ${border}`}
      data-dragging={drop.over ? "true" : undefined}
      data-test-id={part(testId, "drop")}
    >
      <span className="text-body font-medium text-ink">{hasImage ? labels.replace : labels.drop}</span>
      {hasImage ? null : <span className="text-caption text-ink-faint">{labels.dropHint}</span>}
    </div>
    </>
  );
}
