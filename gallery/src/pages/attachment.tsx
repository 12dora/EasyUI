import { Button, Dialog } from "@easy-enterprise/ui";
import { AttachmentField, type AttachmentFieldSize, type AttachmentItem, type AttachmentUploadContext } from "@easy-enterprise/ui/primitives/attachment-field";
import { createDisplayUrlCache, ProtectedImage, UploadRequestError } from "@easy-enterprise/ui/upload";
import { ImagePreview, ProtectedImageGallery, type ImagePreviewItem } from "@easy-enterprise/ui/upload/preview";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { ImageCropDemo } from "./attachment-crop";

/*
 * 附件字段:上传由宿主完成。这里的假上传约 2 秒报完进度;视频再「处理中」1.5 秒(模拟转码);
 * 文件名含「失败」时在 60% 处出错(可重试),失败行显示服务端给的原因。真实宿主把 context 直接转给 uploadMultipart。
 */

const SAMPLE: readonly AttachmentItem[] = [
  { id: "a1", name: "合同扫描件.pdf", size: 1_248_000, mime: "application/pdf" },
  { id: "a2", name: "报价单-BJ-2026-042.xlsx", size: 86_000, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
];

const PROCESSING: readonly AttachmentItem[] = [
  { id: "p1", name: "产品演示.mp4", size: 48_600_000, mime: "video/mp4", processing: true },
  ...SAMPLE.slice(0, 1),
];

const LONG: readonly AttachmentItem[] = [
  { id: "l1", name: "华东区域重点客户季度经营分析与回款风险跟踪汇总报告-终版-已审阅.pdf", size: 5_600_000, mime: "application/pdf" },
];

const TICK_MS = 200;
const STEP = 0.1;
const TRANSCODE_MS = 1500;

function storedOf(file: File): AttachmentItem {
  return { id: `${file.name}-${file.size}-${Date.now()}`, name: file.name, size: file.size, mime: file.type };
}

/** 模拟服务端 422 的 detail:缺省经 readErrorInfo 取出,显示在失败行。 */
const SERVER_REASON = "文件已损坏,请重新导出后上传";

function fakeUpload(file: File, { signal, onProgress }: AttachmentUploadContext): Promise<AttachmentItem> {
  return new Promise((resolve, reject) => {
    let ratio = 0;
    let timer = 0;
    const fail = (reason: Error) => {
      window.clearInterval(timer);
      reject(reason);
    };
    const finish = () => {
      window.clearInterval(timer);
      const delay = file.type.startsWith("video/") ? TRANSCODE_MS : 300;
      window.setTimeout(() => (signal.aborted ? undefined : resolve(storedOf(file))), delay);
    };
    timer = window.setInterval(() => {
      ratio = Math.min(1, ratio + STEP);
      onProgress({ ratio });
      if (file.name.includes("失败") && ratio >= 0.6) fail(new UploadRequestError(SERVER_REASON, 422, { detail: SERVER_REASON }));
      else if (ratio >= 1) finish();
    }, TICK_MS);
    signal.addEventListener("abort", () => fail(new DOMException("Aborted", "AbortError")), { once: true });
  });
}

/** 不报进度的上传:只有不确定进度条。 */
function fakeUploadNoProgress(file: File): Promise<AttachmentItem> {
  return new Promise((resolve) => window.setTimeout(() => resolve(storedOf(file)), 1200));
}

interface LiveProps {
  initial: readonly AttachmentItem[];
  maxCount?: number;
  accept?: string;
  upload?: typeof fakeUpload;
  locale?: "en";
  size?: AttachmentFieldSize;
  /** 给了就渲染一个 `<label htmlFor>`,点标签聚焦添加钮。 */
  id?: string;
  paste?: boolean;
}

function LiveAttachment({ initial, maxCount, accept, upload = fakeUpload, locale, size, id, paste }: LiveProps) {
  const [items, setItems] = useState<AttachmentItem[]>([...initial]);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {id ? (
        <label htmlFor={id} className="text-caption text-ink-soft">
          报销凭证
        </label>
      ) : null}
      <AttachmentField id={id} size={size} items={items} onChange={setItems} onUpload={upload} onBusyChange={setBusy} maxCount={maxCount} accept={accept} locale={locale} paste={paste} />
      <span className="text-caption text-ink-faint">{busy ? "上传中,保存暂不可用" : `${items.length} 个附件`}</span>
    </div>
  );
}

const IMAGE_CACHE = createDisplayUrlCache();
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="128"><rect width="240" height="128" fill="#e8ece9"/><text x="120" y="70" font-size="14" text-anchor="middle" fill="#4a5a52">attachment:demo</text></svg>';

/** 模拟带鉴权的接口: 宿主在 load 里加 Authorization 头再取 Blob。 */
function fakeImageLoad(ms: number, fail = false) {
  return () =>
    new Promise<Blob>((resolve, reject) =>
      window.setTimeout(() => (fail ? reject(new Error("401")) : resolve(new Blob([SVG], { type: "image/svg+xml" }))), ms),
    );
}

const NEVER = () => new Promise<Blob>(() => undefined);

function ProtectedImageDemo() {
  return (
    <Demo title="受保护图片" description="ProtectedImage:只能带鉴权头取的图片由宿主 load 取 Blob,同一附件共享缓存,卸载时释放。">
      <StateGrid columns={3}>
        <Variant label="已加载(两处同一附件只取一次)">
          <div className="flex flex-wrap gap-2">
            <ProtectedImage src="attachment:demo" alt="示意图" load={fakeImageLoad(600)} cache={IMAGE_CACHE} className="h-32 w-auto max-w-full rounded-md" />
            <ProtectedImage src="attachment:demo" alt="示意图" load={fakeImageLoad(600)} cache={IMAGE_CACHE} className="h-32 w-auto max-w-full rounded-md" />
          </div>
        </Variant>
        <Variant label="加载中">
          <ProtectedImage src="attachment:pending" alt="示意图" load={NEVER} cache={IMAGE_CACHE} className="h-32 w-60 rounded-md" />
        </Variant>
        <Variant label="加载失败">
          <ProtectedImage src="attachment:denied" alt="合同扫描件" load={fakeImageLoad(300, true)} cache={IMAGE_CACHE} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const PHOTO_TINTS = ["#e8ece9", "#e6ebf2", "#f2ece4", "#ece6f0"];

/** 预览演示: 每个附件一张不同底色的示意图; id 含 denied 时模拟 401。 */
function photoLoad(id: string): Promise<Blob> {
  const index = Number(id.replace(/\D/g, "")) || 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560"><rect width="800" height="560" fill="${PHOTO_TINTS[index % PHOTO_TINTS.length]}"/><text x="400" y="290" font-size="40" text-anchor="middle" fill="#4a5a52">现场照片 ${index}</text></svg>`;
  return new Promise((resolve, reject) =>
    window.setTimeout(() => (id.includes("denied") ? reject(new Error("401")) : resolve(new Blob([svg], { type: "image/svg+xml" }))), 400),
  );
}

const PHOTOS: readonly ImagePreviewItem[] = [
  { src: "attachment:photo-1", alt: "现场照片 1" },
  { src: "attachment:photo-2", alt: "现场照片 2" },
  { src: "attachment:photo-3", alt: "现场照片 3" },
  { src: "attachment:photo-denied", alt: "无权查看的照片" },
];

function PreviewInDialog() {
  const [dialog, setDialog] = useState(false);
  const [preview, setPreview] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setDialog(true)}>
        打开对话框
      </Button>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="验收记录">
        <div className="flex flex-col items-start gap-3">
          <span className="text-body text-ink-soft">在对话框里打开预览,第一次 Esc 只关预览。</span>
          <Button onClick={() => setPreview(true)}>预览照片</Button>
        </div>
        <ImagePreview items={PHOTOS.slice(0, 3)} open={preview} onOpenChange={setPreview} load={photoLoad} cache={IMAGE_CACHE} />
      </Dialog>
    </>
  );
}

function ImagePreviewDemo() {
  return (
    <Demo title="图片预览" description="ProtectedImageGallery:缩略图是 ProtectedImage,点击或 Enter 在该张打开 ImagePreview(放大 / 缩小 / 旋转 / 左右切换);从 @easy-enterprise/ui/upload/preview 引入(需 EasyAntdProvider);预览只持有当前张与相邻张的 blob URL,翻出即释放,关闭全部释放。取不到的图片在预览里显示提示。">
      <StateGrid columns={2}>
        <Variant label="缩略图组">
          <ProtectedImageGallery items={PHOTOS} load={photoLoad} cache={IMAGE_CACHE} thumbClassName="h-20 w-28 object-cover" />
        </Variant>
        <Variant label="盖在对话框上(Esc 先关预览)">
          <PreviewInDialog />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function AttachmentPage() {
  return (
    <div data-gallery-page="attachment" className="flex flex-col gap-8">
      <Demo title="附件" description="选择或拖入文件:行内显示百分比进度,上传中可取消,失败行显示服务端原因(uploadErrorMessage,缺省 readErrorInfo)并可重试;上传期间 onBusyChange 通知宿主禁用保存。">
        <StateGrid columns={2}>
          <Variant label="空(文件名含「失败」模拟出错)">
            <LiveAttachment initial={[]} />
          </Variant>
          <Variant label="已有附件">
            <LiveAttachment initial={SAMPLE} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="处理中" description="字节传完、服务端尚未返回(转码 / 转存网盘)时显示「处理中」;已保存但仍在处理的附件传 processing,不给下载链接。">
        <StateGrid columns={2}>
          <Variant label="已保存 · 处理中(选视频看上传后的处理中)">
            <LiveAttachment initial={PROCESSING} accept="video/*,.pdf" />
          </Variant>
          <Variant label="宿主不报进度(不确定进度条)">
            <LiveAttachment initial={[]} upload={fakeUploadNoProgress} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="限制与状态" description="一次选的文件超过剩余名额时收下前 N 个、其余报错;空文件不上传。只读且无附件显示「无附件」。">
        <StateGrid columns={3}>
          <Variant label="最多 2 个 · 仅 PDF">
            <LiveAttachment initial={[]} maxCount={2} accept=".pdf" />
          </Variant>
          <Variant label="只读(disabled)">
            <AttachmentField items={SAMPLE} onChange={() => undefined} onUpload={fakeUpload} disabled />
          </Variant>
          <Variant label="只读 · 无附件">
            <AttachmentField items={[]} onChange={() => undefined} onUpload={fakeUpload} disabled testId="attachment-readonly-empty" />
          </Variant>
          <Variant label="手机 · 大号整宽添加钮(size=lg)+ 标签 htmlFor(id)">
            <LiveAttachment initial={[]} size="lg" id="attachment-demo-receipts" />
          </Variant>
          <Variant label="超长文件名">
            <LiveAttachment initial={LONG} />
          </Variant>
          <Variant label="English">
            <LiveAttachment initial={SAMPLE.slice(0, 1)} locale="en" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="粘贴添加" description="点一下字段里的「添加附件」使其获得焦点,再按 Ctrl / ⌘+V 粘贴剪贴板里的文件(如截图),与拖入同一条校验与上传路径;paste={false} 关闭,纯文本粘贴不受影响。">
        <StateGrid columns={2}>
          <Variant label="默认(开启)">
            <LiveAttachment initial={[]} />
          </Variant>
          <Variant label="paste={false}">
            <LiveAttachment initial={[]} paste={false} />
          </Variant>
        </StateGrid>
      </Demo>
      <ProtectedImageDemo />
      <ImagePreviewDemo />
      <ImageCropDemo />
    </div>
  );
}
