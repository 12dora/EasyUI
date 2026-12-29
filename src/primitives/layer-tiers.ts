/**
 * 浮层 z 档的唯一出处(与 antd 对齐,见 UI-RULES §15)。同档按 body 中先后叠放;
 * antd Modal / Drawer 须 `destroyOnHidden`(easy-ui/require-antd-modal-destroy),否则重开时留在原位、压在侧滑下。
 */
export const LAYER_Z = {
  modal: 1000,
  fieldTip: 1040,
  popover: 1050,
  tour: 1070,
  toast: 1100,
} as const;

/** 对应的 Tailwind 类(完整字面量供扫描);tour 由 antd 给。 */
export const LAYER_Z_CLASS = {
  modal: "z-[1000]",
  fieldTip: "z-[1040]",
  popover: "z-[1050]",
  toast: "z-[1100]",
} as const;
