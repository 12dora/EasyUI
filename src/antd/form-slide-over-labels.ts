// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface FormSlideOverLabels {
  /** 底栏提交按钮(缺省);宿主 `submitLabel` 优先。 */
  submit: string;
  cancel: string;
  /** `mode="create"` 的标题模板,`{name}` 换成宿主的 `title`(对象名)。 */
  createTitle: string;
  /** `mode="edit"` 的标题模板。 */
  editTitle: string;
  /** 保存成功的提示(缺省);宿主 `savedMessage` / `onSubmit` 返回的文案优先。 */
  saved: string;
  /** 认不出原因时顶部报错的兜底(`errorCopy.fallback` 缺省)。 */
  failed: string;
}

/** `FormSlideOver` / `FormDialog` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。关闭确认沿用 `UNSAVED_CHANGES_LABEL_CATALOG`。 */
export const FORM_SLIDE_OVER_LABEL_CATALOG: BilingualLabels<FormSlideOverLabels> = {
  name: "formSlideOver",
  "zh-CN": { submit: "保存", cancel: "取消", createTitle: "新建{name}", editTitle: "编辑{name}", saved: "已保存", failed: "保存失败，请稍后重试" },
  en: { submit: "Save", cancel: "Cancel", createTitle: "New {name}", editTitle: "Edit {name}", saved: "Saved", failed: "Could not save. Try again later." },
};
