/**
 * Default copy of the FileBrowser (pure data, server-safe).
 * Placeholders: `{n}` = item count, `{size}` = formatted byte total, `{name}` = folder name, `{ext}` = file extension.
 * `reject*` = upload rejections (see `uploadRejectionText`).
 */
import type { BilingualLabels } from "../label-locale";
import type { FileBrowserUploadRejection } from "./types";

export interface FileBrowserLabels {
  region: string;
  back: string;
  forward: string;
  up: string;
  refresh: string;
  createFolder: string;
  uploadFiles: string;
  uploadFolder: string;
  more: string;
  search: string;
  viewToggle: string;
  viewList: string;
  viewIcons: string;
  pathBar: string;
  listName: string;
  colName: string;
  colSize: string;
  colModified: string;
  colKind: string;
  sortAscending: string;
  sortDescending: string;
  selectAll: string;
  selectItem: string;
  kindDir: string;
  kindLink: string;
  kindOther: string;
  kindFile: string;
  kindFileExt: string;
  countItems: string;
  countSelected: string;
  countSelectedSize: string;
  countFiltered: string;
  empty: string;
  emptySearch: string;
  loading: string;
  dropHere: string;
  dropHereRoot: string;
  rejectTooMany: string;
  rejectTooDeep: string;
  rejectReadFailed: string;
}

export const FILE_BROWSER_LABEL_CATALOG: BilingualLabels<FileBrowserLabels> = {
  name: "file-browser",
  "zh-CN": {
    region: "文件浏览",
    back: "后退",
    forward: "前进",
    up: "上一级",
    refresh: "刷新",
    createFolder: "新建文件夹",
    uploadFiles: "上传文件",
    uploadFolder: "上传文件夹",
    more: "更多",
    search: "搜索",
    viewToggle: "显示方式",
    viewList: "列表",
    viewIcons: "图标",
    pathBar: "路径",
    listName: "文件列表",
    colName: "名称",
    colSize: "大小",
    colModified: "修改时间",
    colKind: "种类",
    sortAscending: "升序",
    sortDescending: "降序",
    selectAll: "全选",
    selectItem: "选择「{name}」",
    kindDir: "文件夹",
    kindLink: "链接",
    kindOther: "其他",
    kindFile: "文件",
    kindFileExt: "{ext} 文件",
    countItems: "{n} 项",
    countSelected: "已选 {n} 项",
    countSelectedSize: "已选 {n} 项，共 {size}",
    countFiltered: "{n} 项匹配",
    empty: "此文件夹为空",
    emptySearch: "没有匹配的项目",
    loading: "正在加载",
    dropHere: "拖放到此处上传到「{name}」",
    dropHereRoot: "拖放到此处上传",
    rejectTooMany: "文件数量超过上限，未上传",
    rejectTooDeep: "文件夹层级过深，未上传",
    rejectReadFailed: "有文件无法读取，未上传",
  },
  en: {
    region: "File browser",
    back: "Back",
    forward: "Forward",
    up: "Enclosing folder",
    refresh: "Refresh",
    createFolder: "New folder",
    uploadFiles: "Upload files",
    uploadFolder: "Upload folder",
    more: "More",
    search: "Search",
    viewToggle: "View",
    viewList: "List",
    viewIcons: "Icons",
    pathBar: "Path",
    listName: "Files",
    colName: "Name",
    colSize: "Size",
    colModified: "Date modified",
    colKind: "Kind",
    sortAscending: "ascending",
    sortDescending: "descending",
    selectAll: "Select all",
    selectItem: "Select “{name}”",
    kindDir: "Folder",
    kindLink: "Link",
    kindOther: "Other",
    kindFile: "File",
    kindFileExt: "{ext} file",
    countItems: "{n} items",
    countSelected: "{n} selected",
    countSelectedSize: "{n} selected, {size}",
    countFiltered: "{n} matching",
    empty: "This folder is empty",
    emptySearch: "No matching items",
    loading: "Loading",
    dropHere: "Drop here to upload to “{name}”",
    dropHereRoot: "Drop here to upload",
    rejectTooMany: "Too many files; nothing was uploaded",
    rejectTooDeep: "Folders are nested too deeply; nothing was uploaded",
    rejectReadFailed: "Some files could not be read; nothing was uploaded",
  },
};

const REJECTION_LABEL = {
  too_many_files: "rejectTooMany",
  too_deep: "rejectTooDeep",
  read_failed: "rejectReadFailed",
} as const satisfies Record<FileBrowserUploadRejection, keyof FileBrowserLabels>;

/** Default text for an upload rejection (shown as a toast when the host gives no `onUploadRejected`). */
export function uploadRejectionText(reason: FileBrowserUploadRejection, labels: FileBrowserLabels): string {
  return labels[REJECTION_LABEL[reason]];
}

/** `{key}` placeholder interpolation. */
export function formatFileLabel(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
