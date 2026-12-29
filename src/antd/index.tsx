"use client";

/**
 * `@easy-enterprise/ui/antd` — the one antd `ConfigProvider` every Easy* host
 * mounts, instead of each copying its own theme bridge.
 *
 * antd is an **optional peer**: like `./table` and `./enterprise-local-accounts`
 * this entry is deliberately off the main barrel, so a host that never imports
 * it never pulls antd into its bundle.
 *
 *   import { EasyAntdProvider } from "@easy-enterprise/ui/antd";
 *
 *   <EasyAntdProvider locale={locale === "en" ? "en" : "zh-CN"}>{children}</EasyAntdProvider>
 *
 * Mount it **once**, around the app content (the protected shell plus any public
 * page that renders antd). Never nest a second `cssVar` `ConfigProvider` inside
 * it — antd would inject its `--ant-*` custom properties twice and the two
 * copies would fight; use the `token` / `components` props instead.
 *
 * This module pulls in both locale packs. A host that wants only the active one
 * in its bundle imports the single-locale components from their own subpaths and
 * code-splits them itself:
 *
 *   const Zh = dynamic(() => import("@easy-enterprise/ui/antd/provider-zh").then((m) => m.EasyAntdProviderZh), { ssr: true });
 */

import { uiLocaleOf } from "../label-locale";
import { EasyAntdProviderEn } from "./provider-en";
import { EasyAntdProviderZh } from "./provider-zh";
import type { EasyAntdThemeProps } from "./easy-antd-config";

export { EasyAntdConfig, type EasyAntdThemeProps } from "./easy-antd-config";
export { EasyAntdProviderEn } from "./provider-en";
export { EasyAntdProviderZh } from "./provider-zh";
export { usePendingLabelRender, type PendingLabelRenderOptions } from "./pending-label-render";
export { EASY_ANTD_THEME_TOKEN, createEasyAntdTheme, type EasyAntdToken } from "./theme";
export {
  EASY_APPEARANCE_RADIUS,
  createEasyAntdAppearanceComponents,
  createEasyAntdAppearanceToken,
  isDarkAppearance,
} from "./appearance-token";
export { EASY_ANTD_DARK_ALGORITHM } from "./dark-algorithm";

export type EasyAntdLocale = "zh-CN" | "en";

export interface EasyAntdProviderProps extends EasyAntdThemeProps {
  locale: EasyAntdLocale;
}

export function EasyAntdProvider({ locale, ...rest }: EasyAntdProviderProps) {
  return uiLocaleOf(locale) === "en" ? <EasyAntdProviderEn {...rest} /> : <EasyAntdProviderZh {...rest} />;
}

export { App } from "antd";
export { PeriodPicker, type PeriodPickerLabels, type PeriodPickerProps } from "../primitives/period-picker";
export { PERIOD_PICKER_LABEL_CATALOG } from "../primitives/period-picker-labels";
export { ENTITY_PICKER_LABEL_CATALOG } from "./entity-picker-labels";
export {
  EntityPicker,
  type EntityPickerItem,
  type EntityPickerLabels,
  type EntityPickerMultipleProps,
  type EntityPickerOptionContext,
  type EntityPickerProps,
  type EntityPickerSingleProps,
} from "./entity-picker";
export { PERSON_PICKER_DISPLAY, personSubjectOf, renderPersonOption, type PersonDisplayRow, type PersonNameRow } from "./person-picker-display";
export {
  useEntitySearch,
  type EntityLoad,
  type EntitySearch,
  type EntitySearchOptions,
  type EntitySearchState,
  type EntitySearchStatus,
} from "./use-entity-search";
export { AddressPicker, type AddressPickerProps } from "./address-picker";
export { ADDRESS_PICKER_LABEL_CATALOG, type AddressPickerLabels } from "./address-picker-labels";
export { clampZoom, degreesPerPixel, latLngToPixel, MAP_ZOOM, pixelToLatLng, PICKER_MAP_SIZE, roundCoordinate, type LatLng, type MapProjection, type MapView } from "./address-picker-map-math";
export { placeText, type AddressCityTexts, type AddressPickerMode } from "./address-picker-suggest";
export {
  pinOf,
  type AddressCoordSystem,
  type AddressNear,
  type AddressRegion,
  type AddressReverse,
  type AddressReverseResult,
  type AddressSearch,
  type AddressSearchOptions,
  type AddressSearchResult,
  type AddressStaticMap,
  type AddressToWgs84,
  type GeoPlace,
  type PinnedPoint,
  type PlaceValue,
  type StaticMapRequest,
  type StaticMapResult,
} from "./address-picker-types";
export { RegionCascader, type RegionCascaderProps, type RegionValue } from "./region-cascader";
export { REGION_CASCADER_LABEL_CATALOG, type RegionCascaderLabels } from "./region-cascader-labels";
export {
  CHINA_DIVISION_SOURCE,
  chinaRegionNames,
  findChinaCity,
  findChinaProvince,
  isSingleLevelRegion,
  listAllChinaCities,
  listChinaCities,
  listChinaProvinces,
  type ChinaCity,
  type ChinaCounty,
  type ChinaProvince,
  type ChinaProvinceOrCity,
  type ChinaRegion,
  type FindChinaRegionByNameOptions,
} from "./region-data";
export { chinaRegionPathNames, findChinaCounty, findChinaRegionByCode, findChinaRegionByName, listChinaCounties, tiandituAdminCode } from "./region-counties";
export { AntdControlSizeScope } from "./antd-control-size";
export { EASY_ANTD_COMPONENTS, EASY_ANTD_WAVE, EASY_FORM_ITEM_GAP, easyAntdFormToken, easyAntdMotionToken, easyRadiusCssVars, type EasyFormDensity } from "./theme";
export { useAntdFieldProps, withField, type AntdFieldOwnProps, type AntdFieldProps } from "./field-adapters";
export { FieldInput, FieldTextArea } from "./field-adapter-input";
export { FieldInputNumber } from "./field-adapter-number";
export { FieldDatePicker, FieldRangePicker } from "./field-adapter-date";
export { FieldSelect } from "./field-adapter-select";
export type { FieldRangePickerProps, FieldRangeQuickProps } from "./field-range-quick";
export { DEFAULT_DATE_RANGE_PRESETS, FILTER_DATE_RANGE_PRESETS, type DatePresetLabels } from "../date-presets";
export { FieldChoiceList, FieldSegmented, FieldSwitch, type FieldChoiceListProps, type FieldSegmentedProps, type FieldSwitchProps } from "./field-adapters-choice";
export type { FieldFocusHandle } from "./field-focus-handle";
export { FieldTransfer, type FieldTransferOption, type FieldTransferProps } from "./field-adapter-transfer";
export { FIELD_TRANSFER_LABEL_CATALOG, type FieldTransferLabels } from "./field-adapter-transfer-labels";
export {
  FormField,
  type FormFieldChromeProps,
  type FormFieldHiddenProps,
  type FormFieldProps,
  type FormFieldVisibleProps,
} from "./form-field";
export { FormFieldGroup, type FormFieldGroupProps } from "./form-field-group";
// antd `Form` 原样再导出:与 `FormField` 配套的表单 store(`Form.useForm` / `Form.List` / `Form.useWatch`)。
export { Form, type FormInstance, type FormItemProps, type FormListFieldData, type FormListOperation, type FormProps, type FormRule } from "./form-store";
// antd 类型原样再导出,宿主不必为类型单独 import antd。
export type { TextAreaRef } from "antd/es/input/TextArea";
export type { DefaultOptionType } from "antd/es/select";
export { FieldGroup, type FieldGroupProps } from "./field-group";
export { ListPagination, type ListPaginationLabels, type ListPaginationProps } from "./list-pagination";
export {
  FieldCascader,
  type FieldCascaderDisplayOption,
  type FieldCascaderHandle,
  type FieldCascaderMultipleProps,
  type FieldCascaderOption,
  type FieldCascaderPath,
  type FieldCascaderProps,
  type FieldCascaderSearch,
  type FieldCascaderSingleProps,
  type FieldCascaderSubject,
} from "./field-adapter-cascader";
export { FieldMentions, getMentions, type FieldMentionsEntity, type FieldMentionsOption, type FieldMentionsParseConfig, type FieldMentionsProps } from "./field-adapter-mentions";
export { FieldTimeRangePicker, type FieldTimeRange, type FieldTimeRangePickerProps } from "./field-adapter-time-range";
export {
  FIELD_CASCADER_LABEL_CATALOG,
  FIELD_MENTIONS_LABEL_CATALOG,
  FIELD_TIME_RANGE_PICKER_LABEL_CATALOG,
  type FieldCascaderLabels,
  type FieldMentionsLabels,
  type FieldTimeRangePickerLabels,
} from "./field-extra-labels";
export { withFormFieldDefaultSpan, withFormFieldValueProp, type FormFieldDefaultSpan, type FormFieldDefaultSpanOptions } from "./form-field-traits";
export { FieldCheckbox, FieldCheckboxGroup, type FieldCheckboxGroupProps, type FieldCheckboxOption, type FieldCheckboxProps } from "./field-adapters-check";
export { FIELD_CHECKBOX_GROUP_LABEL_CATALOG, FIELD_FILE_PICKER_LABEL_CATALOG, type FieldCheckboxGroupLabels, type FieldFilePickerLabels } from "./field-adapters-check-labels";
export { FieldFilePicker, type FieldFilePickerProps } from "./field-adapter-file";
export {
  serverFieldPath,
  useServerErrors,
  type ServerErrorsController,
  type ServerErrorsResult,
  type ServerFieldError,
  type ServerFieldErrors,
  type ServerFieldPath,
  type UseServerErrorsOptions,
} from "./form-field-server-errors";
export { useFormErrorSummary, type FormErrorSummaryController, type UseFormErrorSummaryOptions } from "./form-field-failure";
export { FORM_FIELD_LABEL_CATALOG, FORM_VALIDATE_MESSAGES_CATALOG, type FormFieldLabels, type FormValidateMessages } from "./form-validate-messages-labels";
export {
  StepsForm,
  type StepsFormFinishResult,
  type StepsFormHelpers,
  type StepsFormLabels,
  type StepsFormProps,
  type StepsFormStepProps,
  type StepsFormValues,
} from "./steps-form";
export { STEPS_FORM_LABEL_CATALOG } from "./steps-form-labels";
export { FieldColorPicker, type FieldColorPickerProps } from "./field-adapter-color";
export { UrlField, type UrlFieldProps } from "./field-adapter-url";
export { FieldPlate, PlateInput, type PlateInputProps } from "./plate-input";
export { PLATE_INPUT_LABEL_CATALOG, type PlateInputLabels } from "./plate-input-labels";
export { FieldSlider, type FieldSliderProps } from "./field-adapter-slider";
export { FieldTimePicker, type FieldTimePickerProps } from "./field-adapter-time";
export { FieldTagInput, type FieldTagInputProps } from "./field-adapters-more-tag";
export { parseTimeString, toTimeString, type FieldDisabledTimes, type FieldTimeFormat } from "./field-adapters-more-time";
export {
  FIELD_COLOR_PICKER_LABEL_CATALOG,
  FIELD_TAG_INPUT_LABEL_CATALOG,
  FIELD_TIME_PICKER_LABEL_CATALOG,
  type FieldColorPickerLabels,
  type FieldTagInputLabels,
  type FieldTimePickerLabels,
} from "./field-adapters-more-labels";
export {
  FieldAutoComplete,
  type FieldAutoCompleteItem,
  type FieldAutoCompleteOption,
  type FieldAutoCompleteProps,
  type FieldAutoCompleteSuggest,
} from "./field-adapter-autocomplete";
export { FIELD_AUTO_COMPLETE_LABEL_CATALOG, type FieldAutoCompleteLabels } from "./field-adapter-autocomplete-labels";
export { FIELD_SELECT_LABEL_CATALOG, type FieldSelectLabels } from "./field-select-labels";
export type { FieldSelectExtraProps } from "./field-select";
export type { FieldSelectProps } from "./field-adapter-types";
export type { FieldSelectOption } from "./field-select-meta";
export type { FieldSelectValueLabel } from "./field-select-options";
export type { SelectCreateAction } from "./select-create-footer";
export { groupDigits, type FieldNumberKind } from "./field-number-kind";
export { isEmptyParent, type ChangeMeta, type ChangeSource } from "./parent-scope";
export { TREE_PICKER_LABEL_CATALOG } from "./tree-picker-labels";
export { TreePicker, type TreePickerBaseProps, type TreePickerLabels, type TreePickerLoad, type TreePickerNode, type TreePickerProps, type TreePickerRoot } from "./tree-picker";
export { Tree, TREE_VIRTUAL_THRESHOLD, type TreeDataNode, type TreeFilterMode, type TreeProps, type TreeSubject, type TreeTitleRender } from "./tree";
export { Splitter, type SplitterPanel, type SplitterProps } from "./splitter";
export { SPLITTER_LABEL_CATALOG, type SplitterLabels } from "./splitter-labels";
export { LIST_PAGINATION_LABEL_CATALOG } from "./list-pagination-labels";
export { QrCode, type QrCodeHandle, type QrCodeProps, type QrCodeStatus } from "./qr-code";
export { Breadcrumb, breadcrumbSlots, type BreadcrumbItem, type BreadcrumbProps } from "./breadcrumb";
export { Carousel, type CarouselProps, type CarouselSlide } from "./carousel";
export { BREADCRUMB_LABEL_CATALOG, CAROUSEL_LABEL_CATALOG, QR_CODE_LABEL_CATALOG, type BreadcrumbLabels, type CarouselLabels, type QrCodeLabels } from "./misc-widget-labels";
export { BACK_TO_TOP_LABEL_CATALOG, FLOAT_ACTION_LABEL_CATALOG, GUIDE_TOUR_LABEL_CATALOG, type BackToTopLabels, type FloatActionLabels, type GuideTourLabels } from "./float-action-labels";
export { BackToTop, FloatAction, floatOffsetStyle, type BackToTopProps, type FloatActionItem, type FloatActionProps, type FloatOffsetProps } from "./float-action";
export { GuideTour, isCoveredByModal, resolveTourTarget, topmostModal, type GuideTourProps, type GuideTourStep } from "./guide-tour";
export { FormSlideOver, type FormOverlayMode, type FormSlideOverLabels, type FormSlideOverProps, type FormSlideOverSaved } from "./form-slide-over";
export { FormDialog, type FormDialogProps } from "./form-dialog";
export { FORM_SLIDE_OVER_LABEL_CATALOG } from "./form-slide-over-labels";
