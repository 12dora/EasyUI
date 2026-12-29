"use client";

/**
 * ImagePreview 的 DOM 接线(内部模块)。
 * - 容器:预览挂到本组件自己建在 body 下的节点里(`data-test-id` = testId),卸载即移除。
 *   每次打开都重新挂到 body 末尾:先建好的容器排在之后才打开的 Dialog 前面时,Dialog 会认为自己没被盖住,
 *   焦点陷阱把预览里的 Tab 拉回 Dialog。
 * - 读屏名:antd 的关闭与左右切换按钮没有可访问名称(只有英文图标名),也收不到自定义属性;
 *   打开期间监听容器子树,给这三个按钮补 `aria-label` / `title` / `data-test-id`(幂等,只在值不同时写)。
 */
import { useEffect, useLayoutEffect, useState } from "react";

import { partId } from "../primitives/test-id";
import type { ImagePreviewLabels } from "./image-preview-labels";

export function usePreviewContainer(open: boolean, testId: string | undefined): HTMLElement | null {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const node = document.createElement("div");
    node.setAttribute("data-part", "image-preview");
    document.body.appendChild(node);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 容器须在挂载后创建(SSR 无 document),建好再渲染预览
    setContainer(node);
    return () => {
      node.remove();
      setContainer(null);
    };
  }, []);
  useLayoutEffect(() => {
    if (container && open && container !== document.body.lastElementChild) document.body.appendChild(container);
  }, [container, open]);
  useLayoutEffect(() => {
    if (!container) return;
    if (testId) container.setAttribute("data-test-id", testId);
    else container.removeAttribute("data-test-id");
  }, [container, testId]);
  return container;
}

function setAttr(element: Element, name: string, value: string | undefined): void {
  if (value === undefined) {
    if (element.hasAttribute(name)) element.removeAttribute(name);
  } else if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

interface ButtonPatch {
  selector: string;
  label: string;
  part: string;
}

function patchButtons(container: HTMLElement, patches: readonly ButtonPatch[], testId: string | undefined): void {
  for (const { selector, label, part } of patches) {
    for (const button of container.querySelectorAll(selector)) {
      setAttr(button, "aria-label", label);
      setAttr(button, "title", label);
      setAttr(button, "data-test-id", partId(testId, part));
    }
  }
}

export function usePreviewSwitchLabels(container: HTMLElement | null, open: boolean, labels: ImagePreviewLabels, testId: string | undefined): void {
  const { close, prev, next } = labels;
  useEffect(() => {
    if (!container || !open) return undefined;
    const patches: ButtonPatch[] = [
      // 类名前缀随 ConfigProvider prefixCls 变化,只认后缀
      { selector: 'button[class*="-preview-close"]', label: close, part: "close" },
      { selector: 'button[class*="-preview-switch-prev"]', label: prev, part: "prev" },
      { selector: 'button[class*="-preview-switch-next"]', label: next, part: "next" },
    ];
    const patch = () => patchButtons(container, patches, testId);
    patch();
    const observer = new MutationObserver(patch);
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [container, open, close, prev, next, testId]);
}

function syncExistingImageState(container: HTMLElement, activeUrl: string, setLoaded: (loaded: boolean) => void): void {
  for (const img of container.querySelectorAll("img")) {
    if (img.getAttribute("src") === activeUrl) {
      if (img.complete) setLoaded(img.naturalWidth > 0);
      return;
    }
  }
}

/** 跟踪当前显示地址的 `<img>` 是否实际加载成功;地址变化或报 `error` 时重置为 false,挂载或重开时同步已完成图片的 `complete` / `naturalWidth`。 */
export function usePreviewImageLoaded(container: HTMLElement | null, activeUrl: string): boolean {
  const [prevUrl, setPrevUrl] = useState(activeUrl);
  const [loaded, setLoaded] = useState(false);
  if (prevUrl !== activeUrl) {
    setPrevUrl(activeUrl);
    if (loaded) setLoaded(false);
  }
  useLayoutEffect(() => {
    if (!container || !activeUrl) return undefined;
    syncExistingImageState(container, activeUrl, setLoaded);
    const isCurrentImg = (target: EventTarget | null) =>
      target instanceof HTMLImageElement && target.getAttribute("src") === activeUrl;
    const onLoad = (event: Event) => {
      if (isCurrentImg(event.target)) setLoaded(true);
    };
    const onError = (event: Event) => {
      if (isCurrentImg(event.target)) setLoaded(false);
    };
    container.addEventListener("load", onLoad, true);
    container.addEventListener("error", onError, true);
    return () => {
      container.removeEventListener("load", onLoad, true);
      container.removeEventListener("error", onError, true);
    };
  }, [container, activeUrl]);
  return Boolean(activeUrl) && loaded;
}
