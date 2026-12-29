/**
 * `@easy-enterprise/ui/antd/entity-picker` —— 远程查找选择器 `EntityPicker`、人员选项的显示约定与查询钩子。
 * `@easy-enterprise/ui/antd` 同名再导出。
 */

export {
  EntityPicker,
  type EntityPickerItem,
  type EntityPickerLabels,
  type EntityPickerMultipleProps,
  type EntityPickerOptionContext,
  type EntityPickerProps,
  type EntityPickerSingleProps,
} from "./entity-picker";
export { ENTITY_PICKER_LABEL_CATALOG } from "./entity-picker-labels";
export { PERSON_PICKER_DISPLAY, personSubjectOf, renderPersonOption, type PersonDisplayRow, type PersonNameRow } from "./person-picker-display";
export {
  useEntitySearch,
  type EntityLoad,
  type EntitySearch,
  type EntitySearchOptions,
  type EntitySearchState,
  type EntitySearchStatus,
} from "./use-entity-search";
