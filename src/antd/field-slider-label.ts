"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/** antd `Form.Item` 的行容器类名:标签与控件同在其中。 */
const FORM_ITEM_SELECTOR = ".ant-form-item";

/** 在控件所属的 `Form.Item` 行里找 `for` 指向控件 id 的 `<label>`(不用属性选择器,id 里的特殊字符无需转义)。 */
function labelFor(control: HTMLElement, controlId: string): HTMLLabelElement | undefined {
  const scope = control.closest(FORM_ITEM_SELECTOR) ?? control.ownerDocument;
  return Array.from(scope.querySelectorAll("label")).find((label) => label.htmlFor === controlId);
}

/**
 * 裸 antd `Form.Item`(没有库 `Field` 上下文)里,从控件 id 反查 `Form.Item` 标签并返回可做 `aria-labelledby` 的 id。
 * antd 的 `<label>` 自己没有 id:没有时补一个 `${controlId}-label`(antd 不管理标签的 id 属性,重渲染不会抹掉)。
 * 标签可以晚到 / 被移除 / 被换成新节点(`label` 属性动态变化):观察所属 `Form.Item` 的子树,随标签节点复查,不留旧 id。
 * `skip` 为真(已有 `Field` 的 labelId 或调用方给了 `aria-label`)或找不到标签时返回 `undefined`。
 */
function useFormItemLabelId(ref: RefObject<HTMLElement | null>, controlId: string | undefined, skip: boolean): string | undefined {
  const [labelId, setLabelId] = useState<string>();
  useLayoutEffect(() => {
    const control = ref.current;
    if (skip || !control || !controlId) {
      setLabelId(undefined);
      return undefined;
    }
    const sync = () => {
      const label = labelFor(control, controlId);
      if (label && !label.id) label.id = `${controlId}-label`;
      setLabelId(label?.id || undefined);
    };
    sync();
    const scope = control.closest(FORM_ITEM_SELECTOR);
    if (!scope || typeof MutationObserver === "undefined") return undefined;
    const observer = new MutationObserver(sync);
    observer.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ["for"] });
    return () => observer.disconnect();
  }, [ref, controlId, skip]);
  return labelId;
}

/** 手柄的 `aria-labelledby`:库 `Field` 的 labelId 优先;其次调用方的 `aria-label`(不挂 labelledby);都没有再反查 `Form.Item` 的标签。 */
export function useSliderLabelId(ref: RefObject<HTMLElement | null>, controlId: string | undefined, fieldLabelId: string | undefined, ariaLabel: string | undefined): string | undefined {
  const fromFormItem = useFormItemLabelId(ref, controlId, Boolean(fieldLabelId) || Boolean(ariaLabel));
  return fieldLabelId ?? fromFormItem;
}
