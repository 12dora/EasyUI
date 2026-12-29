/**
 * 更多 antd 控件接入 `Field` / antd `Form.Item`(取值都是宿主好存的原始值),每个控件一个文件,按需引用不连带其他控件:
 *
 *   <FieldTimePicker value="09:30" onChange={setTime} minuteStep={15} />      // "HH:mm" 字符串(field-adapter-time.tsx)
 *   <FieldSlider value={60} onChange={setValue} withInput />                    // 数字,可带右侧输入框(field-adapter-slider.tsx)
 *   <FieldColorPicker value="#1F5EFF" onChange={setColor} />                   // hex 字符串,预设为主题色板(field-adapter-color.tsx)
 *   <FieldTagInput value={tags} onChange={setTags} max={10} />                  // string[](field-adapters-more-tag.tsx)
 *
 * 本文件只是汇总;库内引用请直接指向单个控件的文件。
 */

export { FieldColorPicker, hexOf, type FieldColorPickerProps } from "./field-adapter-color";
export { FieldSlider, type FieldSliderProps } from "./field-adapter-slider";
export { FieldTimePicker, type FieldTimePickerProps } from "./field-adapter-time";
export { FieldTagInput, normalizeTags, type FieldTagInputProps } from "./field-adapters-more-tag";
export { parseTimeString, toTimeString, type FieldDisabledTimes, type FieldTimeFormat } from "./field-adapters-more-time";
