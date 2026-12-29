// 纯函数,不带 "use client":标题 / 主按钮文案按 mode 推导,服务端与测试都可直接导入。
import type { FormSlideOverLabels } from "./form-slide-over-labels";

/**
 * 表单浮层的用途:
 * - `create`:`title` 是对象名(「术语」),标题推导为「新建术语」,主按钮「保存」;
 * - `edit`:标题「编辑术语」,主按钮「保存」;
 * - `action`:`title` 就是动作(「生成催款函」),标题与主按钮共用这句动词,不再另写一遍。
 * 不传 `mode` 时 `title` 原样作标题(显式覆盖),主按钮「保存」。宿主的 `submitLabel` 任何模式下都优先。
 */
export type FormOverlayMode = "create" | "edit" | "action";

export interface FormOverlayTexts {
  title: string;
  submit: string;
}

/** 按 mode 推导标题与主按钮;`submitLabel` 优先于推导结果。 */
export function formOverlayTexts(mode: FormOverlayMode | undefined, title: string, text: FormSlideOverLabels, submitLabel: string | undefined): FormOverlayTexts {
  if (mode === "create") return { title: text.createTitle.replace("{name}", title), submit: submitLabel ?? text.submit };
  if (mode === "edit") return { title: text.editTitle.replace("{name}", title), submit: submitLabel ?? text.submit };
  if (mode === "action") return { title, submit: submitLabel ?? title };
  return { title, submit: submitLabel ?? text.submit };
}
