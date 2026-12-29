import { toast } from "@easy-enterprise/ui";
import { FileBrowser, formatFileSize, type FileBrowserAction, type FileBrowserView } from "@easy-enterprise/ui/file-browser";
import { useMemo, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { addFolder, addUploads, childrenOf, crumbsOf, removeKeys, ROOT, SEED_TREE, type FakeTree } from "./file-browser-parts";

/*
 * FileBrowser: Finder-like two-way file manager over an in-memory tree. Upload (buttons or drag-and-drop, folders
 * included) adds entries, actions 下载 / 删除 / 新建文件夹 change the tree.
 */

function useFakeTree(initialPath: string) {
  const [tree, setTree] = useState<FakeTree>(SEED_TREE);
  const [path, setPath] = useState(initialPath);
  const actions = useMemo<FileBrowserAction[]>(
    () => [
      {
        key: "download",
        label: "下载",
        icon: "download",
        primary: true,
        enabled: (selection) => (selection.length ? true : "先选择要下载的文件"),
        onRun: (selection) => {
          const bytes = selection.reduce((sum, entry) => sum + (entry.size ?? 0), 0);
          toast.success(`已开始下载 ${selection.length} 项（${formatFileSize(bytes)}）`);
        },
      },
      {
        key: "delete",
        label: "删除",
        icon: "trash",
        danger: true,
        enabled: (selection) => selection.length > 0,
        onRun: (selection) =>
          new Promise<void>((resolve) => {
            window.setTimeout(() => {
              setTree((current) => removeKeys(current, selection.map((entry) => entry.key)));
              toast.warning(`已删除 ${selection.length} 项`);
              resolve();
            }, 600);
          }),
      },
    ],
    [],
  );
  return { tree, setTree, path, setPath, actions };
}

interface BrowserProps {
  testId: string;
  initialView?: FileBrowserView;
  initialPath?: string;
  touch?: boolean;
  height?: number;
  locked?: boolean;
}

function Browser({ testId, initialView = "list", initialPath = "/home/ops", touch, height = 420, locked }: BrowserProps) {
  const { tree, setTree, path, setPath, actions } = useFakeTree(initialPath);
  const [view, setView] = useState<FileBrowserView>(initialView);
  const parent = tree[path]?.parent ?? null;
  const entries = useMemo(() => childrenOf(tree, path), [tree, path]);
  return (
    <FileBrowser
      testId={testId}
      path={path}
      crumbs={crumbsOf(tree, path)}
      entries={entries}
      parentPath={parent}
      onNavigate={(next) => (tree[next] ? setPath(next) : toast.warning("该位置不存在"))}
      onOpenFile={(entry) => toast.info(`打开 ${entry.name}`)}
      actions={actions}
      onCreateFolder={() => setTree((current) => addFolder(current, path))}
      onRefresh={() => toast.info("已刷新")}
      onUpload={(files) => {
        setTree((current) => addUploads(current, path, files));
        toast.success(`已上传 ${files.length} 个文件`);
      }}
      onUploadRejected={(reason) => toast.error(reason === "too_deep" ? "文件夹层级过深" : "文件数量超过上限")}
      uploadLimits={{ maxFiles: 500, maxDepth: 8 }}
      view={view}
      onViewChange={setView}
      touch={touch}
      height={height}
      disabled={locked}
      loading={locked}
      truncatedNotice={path === "/var/log" ? "演示：只显示前 40 项" : undefined}
    />
  );
}

export default function FileBrowserPage() {
  return (
    <div className="flex flex-col gap-8">
      <Demo
        title="文件浏览"
        description="FileBrowser：列表 / 图标两种视图；单击选中、⌘/Ctrl 单击增减、Shift 单击连选、空白处拖框选择、⌘/Ctrl+A 全选、Esc 取消；回车 / 双击打开，Backspace 或 ⌘↑ 上级，Alt+← / → 前进后退；右键菜单与工具栏是同一组动作；把文件或整个文件夹拖进来即上传。"
      >
        <Browser testId="file-browser-demo" />
      </Demo>
      <Demo title="图标视图与触屏" description="触屏（粗指针）时每项带勾选标记与全选，点按切换选中，点文件夹名称进入。宿主也可用 touch 强制。">
        <StateGrid columns={2}>
          <Variant label="图标视图">
            <Browser testId="file-browser-icons" initialView="icons" height={320} />
          </Variant>
          <Variant label="触屏选择">
            <Browser testId="file-browser-touch" touch height={320} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo
        title="大文件夹"
        description="超过 100 项时只渲染可见区域附近的行（列表与图标视图均是）；方向键、Home / End、连选、框选与搜索照常可用。直接键入文件名开头可跳到对应项。"
      >
        <StateGrid columns={2}>
          <Variant label="列表视图（2000 项）">
            <Browser testId="file-browser-large" initialPath="/usr/lib" height={320} />
          </Variant>
          <Variant label="图标视图（2000 项）">
            <Browser testId="file-browser-large-icons" initialPath="/usr/lib" initialView="icons" height={320} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="列表加载中锁定" description="disabled：宿主请求目录期间锁定导航、打开、上传、拖放与搜索；选择与操作保持可用。">
        <Browser testId="file-browser-locked" height={240} locked />
      </Demo>
    </div>
  );
}
