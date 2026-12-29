import { Card, CardBody, CardHeader, Field, Switch, toast } from "@easy-enterprise/ui";
import {
  RICH_TEXT_BASIC_CONTROLS_HIDDEN,
  RichMarkdownEditor,
  type RichMarkdownEditorLabels,
  type RichMarkdownImageUpload,
} from "@easy-enterprise/ui/rich-text";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * RichMarkdownEditor 陈列页:完整工具条、业务表单常用的精简工具条、只读阅读态、禁用与长内容。
 * 图片上传模拟宿主的附件接线:存进 Markdown 的是 `attachment:<id>`,显示时再解析成 blob URL。
 */

const LABELS: RichMarkdownEditorLabels = {
  toolbar: "格式",
  undo: "撤销",
  redo: "重做",
  heading2: "标题 2",
  heading3: "标题 3",
  bold: "加粗",
  italic: "斜体",
  strike: "删除线",
  code: "行内代码",
  bulletList: "无序列表",
  orderedList: "有序列表",
  blockquote: "引用",
  codeBlock: "代码块",
  link: "链接",
  image: "图片",
  horizontalRule: "分隔线",
  table: "表格",
  tableTools: "表格操作",
  tableAddRow: "插入行",
  tableAddColumn: "插入列",
  tableDeleteRow: "删除行",
  tableDeleteColumn: "删除列",
  tableDelete: "删除表格",
  linkPrompt: "链接地址",
  linkApply: "确定",
  linkRemove: "移除链接",
  linkCancel: "取消",
  linkInvalid: "请输入 http(s) 或 mailto 链接",
  uploading: "上传中",
  imageAlt: "图片",
};

const MINUTES = `## 华东区域周会纪要

**时间**:2026-10-16 14:00 · **主持**:王小明

### 结论

1. 合同 HT-2026-118 本周内完成法务审批。
2. 回款跟进名单见下表,逾期 30 天以上的由*张三*牵头。

| 客户 | 应收 | 负责人 |
| --- | --- | --- |
| 华东精工 | ¥128,000 | 张三 |
| 星河物流 | ¥46,500 | 李娜 |

> 下次周会改到周四上午。

详见 [合同台账](https://example.com/contracts)。`;

const NOTE = "客户要求 **11 月 5 日前** 交付首批设备,安装调试另行报价。";

const LONG = Array.from({ length: 8 }, (_, index) => `${index + 1}. 第 ${index + 1} 项跟进事项:确认交付节点与验收标准,同步给项目组。`).join("\n");

const ATTACHMENT_SCHEMES = ["attachment:"] as const;

/** 模拟宿主附件存储:上传返回 `attachment:<id>`,显示时解析成 blob URL;卸载时释放。 */
function useAttachmentStore() {
  const store = useRef(new Map<string, string>());
  useEffect(() => {
    const urls = store.current;
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
    };
  }, []);
  const upload = useCallback((file: File): Promise<RichMarkdownImageUpload> => {
    const id = `att-${store.current.size + 1}`;
    store.current.set(id, URL.createObjectURL(file));
    return Promise.resolve({ src: `attachment:${id}`, alt: file.name });
  }, []);
  const resolve = useCallback((src: string) => store.current.get(src.replace(/^attachment:/, "")) ?? src, []);
  return { upload, resolve };
}

function FullDemo() {
  const [value, setValue] = useState(MINUTES);
  const attachments = useAttachmentStore();
  const labelId = useId();
  return (
    <Demo title="完整工具条" description="标题、列表、引用、代码、链接、图片(粘贴 / 拖入 / 按钮上传)、表格。">
      <div className="flex flex-col gap-4 ws-xl:flex-row">
        <div className="min-w-0 flex-1">
          <span id={labelId} className="sr-only">
            会议纪要
          </span>
          <RichMarkdownEditor
            value={value}
            onChange={setValue}
            labels={LABELS}
            aria-labelledby={labelId}
            maxHeight="28rem"
            allowedImageSchemes={ATTACHMENT_SCHEMES}
            onUploadImage={attachments.upload}
            resolveImageSrc={attachments.resolve}
            onUploadError={() => toast.error("图片上传失败")}
            testId="rte-full"
          />
        </div>
        <Card size="sm" className="min-w-0 ws-xl:w-80">
          <CardHeader title="Markdown 输出" meta={`${value.length} 字符`} />
          <CardBody scroll>
            <pre className="whitespace-pre-wrap break-words text-caption text-ink-soft" data-test-id="rte-full-output">
              {value}
            </pre>
          </CardBody>
        </Card>
      </div>
    </Demo>
  );
}

function BasicDemo() {
  const [value, setValue] = useState(NOTE);
  const id = useId();
  return (
    <Demo title="精简工具条" description="业务表单用 RICH_TEXT_BASIC_CONTROLS_HIDDEN 去掉行内代码、代码块、表格、分隔线。">
      <div className="max-w-2xl">
        <Field label="跟进备注" htmlFor={id} hint="支持加粗、列表与链接。">
          <RichMarkdownEditor
            id={id}
            value={value}
            onChange={setValue}
            labels={LABELS}
            aria-label="跟进备注"
            hiddenControls={RICH_TEXT_BASIC_CONTROLS_HIDDEN}
            minHeight="8rem"
            placeholder="记录本次沟通要点"
            testId="rte-basic"
          />
        </Field>
      </div>
    </Demo>
  );
}

function ReadOnlyDemo() {
  const [readOnly, setReadOnly] = useState(true);
  const [value, setValue] = useState(MINUTES);
  return (
    <Demo title="只读阅读态" description="提交后的内容以文档样式展示:无工具条、无边框,高度随内容;可在运行时切换。">
      <div className="flex flex-col gap-3">
        <Switch checked={readOnly} onChange={setReadOnly} label="只读" data-test-id="rte-readonly-toggle" />
        <RichMarkdownEditor value={value} onChange={setValue} labels={LABELS} readOnly={readOnly} aria-label="会议纪要" testId="rte-readonly" />
      </div>
    </Demo>
  );
}

function StateDemo() {
  const [empty, setEmpty] = useState("");
  const [long, setLong] = useState(LONG);
  return (
    <Demo title="状态">
      <StateGrid columns={3}>
        <Variant label="空(占位文字)">
          <RichMarkdownEditor value={empty} onChange={setEmpty} labels={LABELS} placeholder="输入审批意见" minHeight="8rem" hiddenControls={RICH_TEXT_BASIC_CONTROLS_HIDDEN} aria-label="审批意见" testId="rte-empty" />
        </Variant>
        <Variant label="禁用">
          <RichMarkdownEditor value={NOTE} onChange={() => undefined} labels={LABELS} disabled minHeight="8rem" hiddenControls={RICH_TEXT_BASIC_CONTROLS_HIDDEN} aria-label="跟进备注" testId="rte-disabled" />
        </Variant>
        <Variant label="长内容(maxHeight 滚动)">
          <RichMarkdownEditor value={long} onChange={setLong} labels={LABELS} minHeight="8rem" maxHeight="12rem" hiddenControls={RICH_TEXT_BASIC_CONTROLS_HIDDEN} aria-label="跟进事项" testId="rte-long" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

function FillDemo() {
  const [value, setValue] = useState(NOTE);
  return (
    <Demo title="撑满容器" description={'height="fill":编辑器吃掉父级 flex 列的剩余高度,适合弹窗与详情页正文。'}>
      <div className="flex h-80 max-w-2xl flex-col gap-2 border border-ink/10 p-3">
        <span className="text-caption text-ink-soft">工作日志正文</span>
        <RichMarkdownEditor
          value={value}
          onChange={setValue}
          labels={LABELS}
          height="fill"
          hiddenControls={RICH_TEXT_BASIC_CONTROLS_HIDDEN}
          aria-label="工作日志正文"
          testId="rte-fill"
        />
      </div>
    </Demo>
  );
}

export default function RichTextPage() {
  return (
    <div data-gallery-page="rich-text" className="flex flex-col gap-8">
      <FullDemo />
      <BasicDemo />
      <ReadOnlyDemo />
      <FillDemo />
      <StateDemo />
    </div>
  );
}
