"use client";

import { Field } from "@easy-enterprise/ui";
import { EntityPicker, PERSON_PICKER_DISPLAY, type EntityLoad, type EntityPickerLabels, type PersonDisplayRow } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * 人员选择显示预设:`{...PERSON_PICKER_DISPLAY}` 一次给齐 getLabel / getSubject / renderOption ——
 * 姓名、全拼、首字母都能搜,命中标在姓名上,有团队时写在姓名后。拼音列取自后端落库的 name_pinyin* 字段。
 */

type Person = PersonDisplayRow & { id: string };

const PEOPLE: readonly Person[] = [
  { id: "u1", name: "王小明", name_pinyin: "wangxiaoming", name_pinyin_initials: "wxm", team: "华东销售" },
  { id: "u2", name: "张三", name_pinyin: "zhangsan", name_pinyin_initials: "zs", team: "华南销售" },
  { id: "u3", name: "李明", name_pinyin: "liming", name_pinyin_initials: "lm" },
  { id: "u4", name: "欧阳示例", name_pinyin: "ouyangshili", name_pinyin_initials: "oysl", team: "市场部" },
];

const LABELS: EntityPickerLabels = { placeholder: "搜索姓名、拼音或首字母", loading: "加载中", empty: "无匹配人员", failed: "加载失败,请稍后重试", unknown: "已删除或无权限", recent: "最近使用" };

const loadPeople: EntityLoad<Person> = async (query) => {
  const q = query.trim().toLowerCase();
  if (!q) return PEOPLE;
  return PEOPLE.filter((p) => [p.name, p.name_pinyin, p.name_pinyin_initials].some((text) => text?.toLowerCase().includes(q)));
};

export function PersonPickerDemo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Demo title="人员选择预设" description="PERSON_PICKER_DISPLAY:试试「wxm」(首字母)、「zhang」(全拼)、「明」。">
      <div className="ui-stack max-w-md">
        <Field label="人员">
          <EntityPicker<Person> testId="person-picker" {...PERSON_PICKER_DISPLAY} load={loadPeople} value={value} onChange={(next) => setValue(next)} labels={LABELS} />
        </Field>
      </div>
    </Demo>
  );
}
