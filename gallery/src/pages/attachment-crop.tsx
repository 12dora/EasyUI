import { Button } from "@easy-enterprise/ui";
import { useNativeFilePicker } from "@easy-enterprise/ui/primitives";
import { ImageCropDialog, type CropOutput, type ImageCropAspect } from "@easy-enterprise/ui/upload";
import { useEffect, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/** 示例图:横版 1600×900 的渐变 + 网格,裁剪位置一眼可见。 */
function sampleImage(): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#d9e4f5"/><stop offset="1" stop-color="#f2e6d8"/></linearGradient><pattern id="p" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#8a97a8" stroke-opacity=".35"/></pattern></defs><rect width="1600" height="900" fill="url(#g)"/><rect width="1600" height="900" fill="url(#p)"/><circle cx="800" cy="450" r="180" fill="#3d5a80" fill-opacity=".85"/><text x="800" y="470" font-size="64" text-anchor="middle" fill="#fff">示例</text></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

/** 结果预览:持有对象 URL,换图 / 卸载时释放。 */
function useBlobUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return blob ? url : null;
}

interface CropVariantProps {
  aspect: ImageCropAspect | readonly ImageCropAspect[];
  cropShape?: "rect" | "round";
  output: CropOutput;
  previewClassName: string;
  testId: string;
}

function CropVariant({ aspect, cropShape, output, previewClassName, testId }: CropVariantProps) {
  const [source, setSource] = useState<Blob | null>(null);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const resultUrl = useBlobUrl(result);
  function start(blob: Blob) {
    setSource(blob);
    setOpen(true);
  }
  const picker = useNativeFilePicker({
    accept: "image/png,image/jpeg,image/webp",
    onPicked: ([file]) => {
      if (file) start(file);
    },
  });
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={picker.open} testId={`${testId}-pick`}>
          选择图片
        </Button>
        <Button variant="ghost" onClick={() => start(sampleImage())} testId={`${testId}-sample`}>
          用示例图
        </Button>
        <input {...picker.inputProps} aria-label="选择图片" />
      </div>
      {resultUrl && result ? (
        <div className="flex items-center gap-3">
          <img src={resultUrl} alt="裁剪结果" className={previewClassName} data-test-id={`${testId}-result`} />
          <span className="text-caption text-ink-soft">
            {result.type} · {Math.ceil(result.size / 1024)} KB
          </span>
        </div>
      ) : null}
      <ImageCropDialog
        open={open}
        image={source}
        aspect={aspect}
        cropShape={cropShape}
        output={output}
        onCropped={setResult}
        onClose={() => setOpen(false)}
        testId={testId}
      />
    </div>
  );
}

const COVER_OUTPUT: CropOutput = { mime: "image/jpeg", maxBytes: 512 * 1024, maxWidth: 1920 };
const LOGO_OUTPUT: CropOutput = { mime: "image/webp", maxBytes: 128 * 1024, maxWidth: 512 };

export function ImageCropDemo() {
  return (
    <Demo
      title="图片裁剪"
      description="ImageCropDialog:选图后先裁剪再上传。拖动 / 滚轮或双指缩放,裁剪框获焦后方向键移动(Shift 细调),左右旋转 90°;编码与上传期间 busy,Esc 不关。cropToBlob 只开输出尺寸的画布,逐级降质量 / 缩小直到满足 maxBytes。"
    >
      <StateGrid columns={2}>
        <Variant label="封面 16:9(可切原图比例)· JPEG ≤ 512 KB · 宽 ≤ 1920">
          <CropVariant aspect={["16:9", "free"]} output={COVER_OUTPUT} previewClassName="h-24 w-auto rounded-md border border-hairline" testId="crop-cover" />
        </Variant>
        <Variant label="Logo 1:1 · 圆形取景 · WebP ≤ 128 KB · 边长 ≤ 512">
          <CropVariant aspect="1:1" cropShape="round" output={LOGO_OUTPUT} previewClassName="size-24 rounded-full border border-hairline" testId="crop-logo" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
