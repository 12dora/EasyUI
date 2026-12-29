import { Field } from "@easy-enterprise/ui";
import { FieldChoiceList, FieldColorPicker, FieldSlider, FieldTagInput, FieldTimePicker, FieldTransfer, Form } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

const PEOPLE = [
  { key: "u1", name: "王小明", namePinyin: "wangxiaoming", namePinyinInitials: "wxm" },
  { key: "u2", name: "张三", namePinyin: "zhangsan", namePinyinInitials: "zs" },
  { key: "u3", name: "李四", namePinyin: "lisi", namePinyinInitials: "ls" },
  { key: "u4", name: "赵敏", namePinyin: "zhaomin", namePinyinInitials: "zm", codes: ["E1004"] },
];

const CYCLES = [
  { value: "month", title: "按月" },
  { value: "year", title: "按年" },
];

/* 标签 / 时间 / 滑块 / 颜色:取值都是好存的原始值(string[] / "HH:mm" / number / hex)。 */
export function AntdMoreFieldsDemo() {
  const [tags, setTags] = useState(["华东", "重点客户"]);
  const [time, setTime] = useState<string | null>("09:30");
  const [discount, setDiscount] = useState(30);
  const [density, setDensity] = useState(50);
  const [manyTags, setManyTags] = useState(["华东", "华南", "重点客户", "长期合作", "待回访"]);
  const [color, setColor] = useState<string | null>("#1F5EFF");
  const [members, setMembers] = useState<string[]>(["u2"]);
  const [cycle, setCycle] = useState<string | null>("month");
  return (
    <Demo title="更多表单控件">
      <StateGrid columns={2}>
        <Variant label="标签输入">
          <Field label="客户标签">
            <FieldTagInput testId="demo-tags" value={tags} onChange={setTags} max={5} maxLength={10} />
          </Field>
        </Variant>
        <Variant label="时间选择">
          <Field label="开始时间">
            <FieldTimePicker testId="demo-time" value={time} onChange={setTime} minuteStep={15} />
          </Field>
        </Variant>
        <Variant label="滑块与输入框">
          <Field label="折扣">
            <FieldSlider testId="demo-slider" value={discount} onChange={setDiscount} unit="%" withInput />
          </Field>
        </Variant>
        <Variant label="滑块刻度">
          <Field label="水印密度">
            <FieldSlider testId="demo-slider-marks" value={density} onChange={setDensity} min={0} max={100} step={10} marks={{ 0: "稀", 100: "密" }} />
          </Field>
        </Variant>
        <Variant label="滑块独立使用">
          <Form name="demo-bare-slider" layout="vertical" initialValues={{ volume: 40 }}>
            <Form.Item label="音量" name="volume">
              <FieldSlider testId="demo-slider-bare" unit="%" />
            </Form.Item>
          </Form>
        </Variant>
        <Variant label="标签折叠">
          <Field label="重点标签">
            <FieldTagInput testId="demo-tags-collapsed" value={manyTags} onChange={setManyTags} maxTagCount={2} />
          </Field>
          <Field label="全部标签">
            <FieldTagInput testId="demo-tags-responsive" value={manyTags} onChange={setManyTags} maxTagCount="responsive" />
          </Field>
        </Variant>
        <Variant label="颜色选择">
          <Field label="标记色">
            <FieldColorPicker testId="demo-color" value={color} onChange={setColor} />
          </Field>
        </Variant>
        <Variant label="按钮式单选">
          <Field label="计费周期">
            <FieldChoiceList testId="demo-choice" value={cycle} onChange={setCycle} options={CYCLES} variant="button" />
          </Field>
        </Variant>
      </StateGrid>
      <Variant label="穿梭框">
        <Field label="项目成员">
          <FieldTransfer testId="demo-transfer" options={PEOPLE} value={members} onChange={setMembers} />
        </Field>
      </Variant>
    </Demo>
  );
}
