"use client";

/**
 * 图片裁剪对话框:选图后裁成固定比例再上传(封面 16:9、logo / 印章 1:1)。
 *
 *   <ImageCropDialog open={file !== null} image={file} aspect={["16:9", "free"]}
 *     output={{ mime: "image/webp", maxBytes: 512 * 1024, maxWidth: 1920 }}
 *     onCropped={(blob) => upload(blob)} onClose={() => setFile(null)} />
 *
 * - 外壳是库 `Dialog`(Esc 层栈、焦点陷阱);编码与 `onCropped` 进行中 `busy`(Esc / 遮罩 / 关闭都不关)。
 * - 裁剪舞台(react-easy-crop)经 lazyPart 按需加载,外壳与控件不等分包;舞台占位同尺寸。
 * - 拖动 / 双指 / 滚轮缩放;裁剪框获焦后方向键移动(Shift 细调);缩放滑块、左右旋转 90°。
 * - `cropShape="round"` 只是圆形取景,输出仍是方形图片(圆形由显示处裁)。
 * - `onCropped` 成功后自动关闭;它抛错则对话框留着(错误提示由宿主给),用户可重试或取消。
 */
import { useEffect, useState } from "react";

import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { DialogFormActions } from "../primitives/action-row";
import { Button } from "../primitives/button";
import { Dialog } from "../primitives/dialog";
import { lazyPart } from "../primitives/lazy-part";
import { SegmentedToggle } from "../primitives/segmented-toggle";
import { useDefaultLabels } from "../use-default-labels";
import { cropToBlob, CropOutputTooLargeError, type CropArea, type CropOutput } from "./crop-to-blob";
import { IMAGE_CROP_LABEL_CATALOG, type ImageCropLabels } from "./image-crop-labels";
import type { ImageCropStageProps } from "./image-crop-stage";

/** 比例预设;`"free"` = 跟随原图比例;数字为 宽 / 高。 */
export type ImageCropAspect = "16:9" | "4:3" | "1:1" | "free" | number;

export interface ImageCropDialogProps {
  open: boolean;
  onClose: () => void;
  /** 待裁剪的图片(选到的文件 / Blob 或同源 / 允许 CORS 的地址);`null` 时不渲染舞台。 */
  image: Blob | string | null;
  /** 比例:单个值即锁定;数组则显示切换,首项为初值。缺省 `"free"`。 */
  aspect?: ImageCropAspect | readonly ImageCropAspect[];
  /** 取景形状,缺省 `rect`。`round` 只影响取景,输出仍为方形。 */
  cropShape?: "rect" | "round";
  /** 输出格式 / 字节上限 / 宽度上限,见 `cropToBlob`。 */
  output?: CropOutput;
  /** 裁好的图片;返回 Promise 时对话框保持 `busy` 直到完成,成功后关闭。 */
  onCropped: (blob: Blob) => void | Promise<void>;
  labels?: Partial<ImageCropLabels>;
  locale?: UiLocale;
  motion?: MotionProp;
  /** 根(对话框)`data-test-id`;子部件 `-stage` / `-area` / `-image` / `-zoom` / `-aspect` / `-rotate-left` / `-rotate-right` / `-error` / `-actions`(`-cancel` / `-submit`)。 */
  testId?: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

/** 预设 → 宽高比;`null` = 原图比例。 */
export function aspectRatioOf(aspect: ImageCropAspect): number | null {
  if (typeof aspect === "number") return aspect > 0 ? aspect : null;
  if (aspect === "free") return null;
  const [w, h] = aspect.split(":").map(Number);
  return w && h ? w / h : null;
}

/** 预设的显示文字。 */
function aspectText(aspect: ImageCropAspect, freeLabel: string): string {
  if (aspect === "free") return freeLabel;
  if (typeof aspect === "number") return Number.isInteger(aspect) ? `${aspect}:1` : aspect.toFixed(2);
  return aspect;
}

/** 角度归一到 [0, 360)。 */
export function normalizeRotation(rotation: number): number {
  return ((rotation % 360) + 360) % 360;
}

const part = (testId: string | undefined, name: string) => (testId ? `${testId}-${name}` : undefined);

/** 舞台占位:加载中为空;有 `message`(分包 / 解码失败)时作为提示播报。 */
function StagePlaceholder({ message, testId }: { message?: string; testId?: string }) {
  return (
    <div
      role={message ? "alert" : undefined}
      className="flex h-full w-full items-center justify-center rounded-md bg-black/80 px-6 text-center text-caption text-white"
      data-test-id={part(testId, "stage-placeholder")}
    >
      {message}
    </div>
  );
}

type StageProps = ImageCropStageProps & { loadFailedLabel: string };

const LazyStage = /* @__PURE__ */ lazyPart<StageProps>(() => import("./image-crop-stage").then((m) => m.ImageCropStage), {
  fallback: ({ testId }) => <StagePlaceholder testId={testId} />,
  onFailure: (_error, { loadFailedLabel, testId }) => <StagePlaceholder message={loadFailedLabel} testId={testId} />,
});

/** Blob → 对象 URL(随图片更换 / 卸载释放);地址原样返回。 */
function useImageUrl(image: Blob | string | null): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!(image instanceof Blob)) return;
    const url = URL.createObjectURL(image);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setBlobUrl(null);
    };
  }, [image]);
  return typeof image === "string" ? image : blobUrl;
}

/** 每次打开(或换图)一个新会话:缩放、旋转、比例都回到初值。 */
function useCropSession(open: boolean, image: Blob | string | null): number {
  const [session, setSession] = useState(0);
  const [seen, setSeen] = useState({ open, image });
  if (seen.open !== open || seen.image !== image) {
    setSeen({ open, image });
    if (open) setSession((value) => value + 1);
  }
  return session;
}

export function ImageCropDialog(props: ImageCropDialogProps) {
  const session = useCropSession(props.open, props.image);
  return <CropDialogSession key={session} {...props} />;
}

/** 确定:裁剪编码 → 交给宿主 → 关闭;裁剪本身的失败就地提示。 */
function useCropSubmit({ image, output, onCropped, onClose }: Pick<ImageCropDialogProps, "image" | "output" | "onCropped" | "onClose">, labels: ImageCropLabels) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(area: CropArea, rotation: number) {
    if (!image) return;
    setBusy(true);
    setError(null);
    let blob: Blob;
    try {
      blob = await cropToBlob(image, area, rotation, output);
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof CropOutputTooLargeError ? labels.tooLarge : labels.encodeFailed);
      return;
    }
    try {
      await onCropped(blob);
      onClose();
    } catch {
      // 上传等失败由宿主提示;对话框留着,可重试
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

interface CropControlsProps {
  labels: ImageCropLabels;
  aspects: readonly ImageCropAspect[];
  aspectIndex: number;
  onAspect: (index: number) => void;
  zoom: number;
  onZoom: (zoom: number) => void;
  onRotate: (delta: number) => void;
  disabled: boolean;
  testId?: string;
}

/** 舞台下方一行:比例切换(多个预设时)· 缩放滑块 · 左右旋转。 */
function CropControls({ labels, aspects, aspectIndex, onAspect, zoom, onZoom, onRotate, disabled, testId }: CropControlsProps) {
  const options = aspects.map((aspect, index) => ({ value: String(index), label: aspectText(aspect, labels.aspectFree) }));
  return (
    <div className="flex flex-wrap items-center gap-3">
      {aspects.length > 1 ? (
        <SegmentedToggle value={String(aspectIndex)} options={options} onChange={(value) => onAspect(Number(value))} aria-label={labels.aspect} disabled={disabled} testId={part(testId, "aspect")} />
      ) : null}
      <input
        type="range"
        min={MIN_ZOOM}
        max={MAX_ZOOM}
        step={0.01}
        value={zoom}
        disabled={disabled}
        onChange={(event) => onZoom(Number(event.currentTarget.value))}
        aria-label={labels.zoom}
        aria-valuetext={`${Math.round(zoom * 100)}%`}
        className="min-w-32 flex-1 accent-[rgb(var(--action))] disabled:opacity-60"
        data-test-id={part(testId, "zoom")}
      />
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" iconOnly aria-label={labels.rotateLeft} title={labels.rotateLeft} disabled={disabled} onClick={() => onRotate(-90)} testId={part(testId, "rotate-left")}>
          <Icon glyph="undo" />
        </Button>
        <Button variant="ghost" size="sm" iconOnly aria-label={labels.rotateRight} title={labels.rotateRight} disabled={disabled} onClick={() => onRotate(90)} testId={part(testId, "rotate-right")}>
          <Icon glyph="redo" />
        </Button>
      </div>
    </div>
  );
}

function aspectList(aspect: ImageCropDialogProps["aspect"]): readonly ImageCropAspect[] {
  if (aspect === undefined) return ["free"];
  const list = Array.isArray(aspect) ? aspect : [aspect as ImageCropAspect];
  return list.length > 0 ? list : ["free"];
}

type StageAreaProps = Omit<StageProps, "src"> & { src: string | null; failedMessage?: string };

/** 舞台区:有可用地址时是裁剪舞台,否则是同尺寸占位(解码失败时带提示)。 */
function CropStageArea({ src, failedMessage, ...stage }: StageAreaProps) {
  return (
    <div className="relative h-80 w-full overflow-hidden rounded-md max-md:h-64" data-test-id={part(stage.testId, "stage")}>
      {src && !failedMessage ? <LazyStage src={src} {...stage} /> : <StagePlaceholder message={failedMessage} testId={stage.testId} />}
    </div>
  );
}

function CropDialogSession(props: ImageCropDialogProps) {
  const { open, onClose, image, cropShape = "rect", motion, testId } = props;
  const labels = useDefaultLabels(IMAGE_CROP_LABEL_CATALOG, props.labels, props.locale);
  const url = useImageUrl(image);
  const aspects = aspectList(props.aspect);
  const [aspectIndex, setAspectIndex] = useState(0);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [rotation, setRotation] = useState(0);
  const [area, setArea] = useState<CropArea | null>(null);
  /** 浏览器解码不了这张图:舞台换成提示,确定按钮说明原因(换图即新会话,自动复位)。 */
  const [decodeFailed, setDecodeFailed] = useState(false);
  const { busy, error, submit } = useCropSubmit(props, labels);
  const failedMessage = decodeFailed ? labels.decodeFailed : undefined;
  const blockedReason = failedMessage ?? (area ? undefined : labels.preparing);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={labels.title}
      size="lg"
      busy={busy}
      locale={props.locale}
      motion={motion}
      testId={testId}
      footer={
        <DialogFormActions
          cancelLabel={labels.cancel}
          submitLabel={labels.confirm}
          onCancel={onClose}
          onSubmit={() => {
            if (area) void submit(area, rotation);
          }}
          busy={busy}
          blockedReason={blockedReason}
          testId={part(testId, "actions")}
        />
      }
    >
      <CropStageArea
        src={url}
        failedMessage={failedMessage}
        aspect={aspectRatioOf(aspects[aspectIndex] ?? "free")}
        cropShape={cropShape}
        zoom={zoom}
        rotation={rotation}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        onZoomChange={setZoom}
        onAreaChange={setArea}
        onMediaError={() => setDecodeFailed(true)}
        areaLabel={labels.area}
        loadFailedLabel={labels.loadFailed}
        testId={testId}
      />
      <CropControls
        labels={labels}
        aspects={aspects}
        aspectIndex={aspectIndex}
        onAspect={setAspectIndex}
        zoom={zoom}
        onZoom={setZoom}
        onRotate={(delta) => setRotation((value) => normalizeRotation(value + delta))}
        disabled={busy || !url || decodeFailed}
        testId={testId}
      />
      {error ? (
        <p role="alert" className="text-caption text-signal-ink" data-test-id={part(testId, "error")}>
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
