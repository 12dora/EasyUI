"use client";

import type { ReactNode } from "react";

import { HighlightText } from "../primitives/highlight-text";
import type { ChineseQuerySubject } from "../search/chinese-query";
import type { EntityPickerOptionContext } from "./entity-picker";

/** 能按姓名检索的人:名称必有,拼音列有就用(目录接口都带拼音;只有名称的补取结果不带)。字段名与后端 / EasyAuth 目录接口一致(snake_case)。 */
export interface PersonNameRow {
  name: string;
  name_pinyin?: string | null;
  name_pinyin_initials?: string | null;
}

/** 人员选择器 / 表头筛选能认的一行:再加团队(有就写在姓名后)。 */
export interface PersonDisplayRow extends PersonNameRow {
  team?: string | null;
}

/** 姓名、全拼、首字母都能搜人:拼音列取自后端落库的 `name_pinyin*`,前端不推算。 */
export const personSubjectOf = (person: PersonNameRow): ChineseQuerySubject => ({
  name: person.name,
  namePinyin: person.name_pinyin,
  namePinyinInitials: person.name_pinyin_initials,
});

/** 下拉里的一项:姓名按关键字标出命中(含拼音 / 首字母),有团队时在后面写「 · 团队」。 */
export const renderPersonOption = (person: PersonDisplayRow, { query }: EntityPickerOptionContext): ReactNode => (
  <span>
    <HighlightText text={person.name} query={query} subject={personSubjectOf(person)} />
    {person.team ? ` · ${person.team}` : null}
  </span>
);

/**
 * 人员选择器 / 表头人员筛选(`entityColumn`)的共用显示:姓名、拼音与首字母搜索和命中标注。
 * 各选择器 `{...PERSON_PICKER_DISPLAY}` 展开即可;行里另有说明(如业务线)的选择器在展开后自带 `renderOption`。
 */
export const PERSON_PICKER_DISPLAY = {
  getLabel: (person: PersonDisplayRow): string => person.name,
  getSubject: personSubjectOf,
  renderOption: renderPersonOption,
} as const;
