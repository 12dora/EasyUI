/**
 * EasyUI primitives — visual, business-free building blocks.
 * Import from `@easy-enterprise/ui` (the package barrel) or directly, e.g.
 * `import { Button } from "@easy-enterprise/ui/primitives/button"`.
 * 较重的专用界面不进本入口,只走各自子路径:`date-calendar`、`schedule-calendar`、`remote-screen`、
 * `saved-filters`(含 `useSavedFilters`)、`designer-workspace`、`version-history-drawer`、`attachment-field`、`canvas-zoom`。
 */

export { Button, type ButtonProps } from "./button";
export { BUTTON_LABEL_CAP_CLASS, BUTTON_LABEL_CLASS, buttonClasses, type ButtonClassArgs, type ButtonSize, type ButtonVariant } from "./button-classes";
export { Input, Textarea, Select, Field, FieldLabel, type ControlWidth, type ControlSizingProps, type InputProps, type SelectProps, type TextareaProps, type FieldProps } from "./field";
export { FieldStack, FieldStackRow, type FieldStackProps, type FieldStackRowProps } from "./field-stack";
export { FieldControlProvider, FieldLabelPlacementProvider, useFieldLabelPlacementOverride, useFieldControl, useFieldContext, fieldAriaProps, type FieldControlContextValue, type FieldControlOwnProps, type FieldControlState, type FieldErrorDisplay } from "./field-context";
export { InfoTooltip } from "./info-tooltip";
export { HoverCard, type HoverCardProps } from "./hover-card";
export { TruncatedText, type TruncatedTextProps } from "./truncated-text";
export { UrlText, isHttpUrl, maskUserinfo, splitUrl, type SplitUrlOptions, type UrlParts, type UrlTextProps, type UrlTextScheme } from "./url-text";
export { ControlText, type ControlTextProps } from "./control-text";
export { FieldHelp, type FieldHelpProps } from "./field-help";
export { Checkbox, type CheckboxProps } from "./checkbox";
export { ChoiceList, ChoiceRow, type ChoiceListProps, type ChoiceListLabels, type ChoiceOption, type ChoiceRowProps, type ChoiceLayout, type ChoiceVariant, type ChoiceColumns } from "./choice-list";
export { Badge, type BadgeProps, type BadgeTone } from "./badge";
export { ActiveBadge, EnabledBadge } from "./active-badge";
export { PageHeader, PageBackLink, type PageBackNav, type PageBackLinkRenderArgs, type PageBackLinkRenderer, type PageHeaderProps, type PageHeaderBleed, type PageHeaderDataAttributes, type PageHeaderDensity, type PageBackAppearance } from "./page-header";
export { PageLoadingSkeleton, type PageLoadingVariant } from "./page-loading";
export { PageState } from "./page-state";
export { InlineNotice, InlineErrorBanner, type InlineNoticeTone } from "./inline-notice";
export { EmptyState, type EmptyStateAlign, type EmptyStateHeadingLevel, type EmptyStateKind, type EmptyStateProps, type EmptyStateSize, type EmptyStateSurface } from "./empty-state";
export { AppErrorState, type AppErrorHeadingLevel, type AppErrorKind, type AppErrorRetry, type AppErrorSize } from "./app-error-state";
export { PanelSurface } from "./panel-surface";
export { controlContentWidth, textWidthUnits } from "./content-width";
export { ContentSizedScope, useContentSizedControls, useReportContentTexts, type ContentTextsReport } from "./content-sized";
export { FormGrid, FormGridItem, FormGridScope, FormSection, FORM_COLUMN_MIN, FORM_GRID_GAP_VAR, formGridSpanClass, useFormGridCellProps, useFormGridSpanClass, useInFormGrid, type FormGridCellProps, type FormGridGap, type FormGridItemProps, type FormGridMinSpan, type FormGridProps, type FormGridSpan, type FormSectionLabels, type FormSectionProps, type FormSectionSurface } from "./form-grid";
export { FormLayout, useFormLayout, FORM_LABEL_WIDTH, type FormLayoutProps, type FormLabelWidth, type FieldLabelPlacement } from "./form-layout";
export { FormErrorSummary, focusFieldById, type FormErrorSummaryItem, type FormErrorSummaryProps } from "./form-error-summary";
export { useFormGuard, type FormGuardOptions, type FormGuardState } from "./use-form-guard";
export { FormFooter, type FormFooterProps, type FormFooterPlacement, type FormFooterAlign } from "./form-footer";
export { SaveBar, type SaveBarProps, type SaveBarLabels } from "./save-bar";
export {
  RecordNavigator,
  RECORD_NAVIGATOR_LABEL_CATALOG,
  RECORD_NAVIGATOR_WIDTH_CLASS,
  RECORD_NAVIGATOR_COMPACT_WIDTH_CLASS,
  RECORD_NAVIGATOR_COLLAPSED_STORAGE_KEY,
  FLOAT_AVOID_ATTRIBUTE,
  RecordNavigatorPosition,
  recordNavigatorCounterReserve,
  recordNavKeyYields,
  useRecordNavKeys,
  type RecordNavigatorProps,
  type RecordNavigatorSize,
  type RecordNavigatorLayout,
  type RecordNavigatorPositionProps,
  type RecordNavigatorPositionSegment,
  type RecordNavigatorLabels,
  type RecordNavKeysOptions,
} from "./record-navigator";
export { SAVE_BAR_LABEL_CATALOG } from "./save-bar-labels";
export { ActionRow, DialogFormActions } from "./action-row";
export { Form } from "./form";
export { Section, type SectionProps } from "./section";
export { BlockHeader, blockHeaderHasDivider, type BlockHeaderProps, type BlockHeaderSize, type BlockHeaderTitleTag } from "./block-header";
export { GatedBody, GATED_DIM_CLASS } from "./gated-body";
export { Dialog, DialogHeaderAside, type DialogSize } from "./dialog";
export type { InitialFocusTarget } from "./focus-trap";
export { UnsavedChangesProvider, useUnsavedChanges, useLeaveConfirmation, useDirtyState, structuralEqual, DEFAULT_UNSAVED_CHANGES_LABELS, type UnsavedChangesLabels, type UnsavedChangesOptions, type UnsavedChangesProviderProps, type UnsavedChangesContextValue, type LeaveConfirmation, DEFAULT_UNSAVED_CHANGES_LABELS_ZH, UNSAVED_CHANGES_LABEL_CATALOG, UnsavedChangesDialog, type UnsavedChangesDialogProps, type UnsavedChangesSaveAction, type LeaveConfirmRequest, type LeaveTask, type LinkLeaveFilter } from "./unsaved-changes";
export { usePersistedDraft, type PersistedDraft, type PersistedDraftStorage, type UsePersistedDraftOptions } from "./use-persisted-draft";
export { SegmentedToggle, type SegmentedToggleOption, type SegmentedToggleSize } from "./segmented-toggle";
export { Switch, type SwitchProps, type SwitchStateLabels } from "./switch";
export { ToggleGrid, type ToggleGridProps, type ToggleGridItem, type ToggleGridLabels } from "./toggle-grid";
export { TOGGLE_GRID_LABEL_CATALOG } from "./toggle-grid-labels";
export { TabList, TabPanel, tabPanelId, tabTriggerId, type TabDefinition, type TabListProps, type TabListVariant, type TabPanelProps } from "./tabs";
export { Toaster, type ToasterProps } from "./toaster";
export { useOverlayMotion, useExitPresence, type OverlayMotion, type ExitPresence, type ExitPresenceOptions } from "./use-overlay-motion";
export { UserAvatar, avatarInitials } from "./avatar";
export { PersonTag, PersonTagGroup, type PersonTagGroupProps, type PersonTagItem, type PersonTagProps, type PersonTagStatus } from "./person-tag";
export { EntityAvatar, entityInitials, entityPaletteIndex, type EntityAvatarProps, type EntityAvatarShape, type EntityAvatarSize } from "./entity-avatar";
export { StarRating, type StarRatingAccessibleName, type StarRatingDisplayProps, type StarRatingInputProps, type StarRatingLabels, type StarRatingProps, type StarRatingSize } from "./star-rating";
export { DiffRows, type DiffRow, type DiffRowsLabels, type DiffRowsProps } from "./diff-rows";
export { VERSION_HISTORY_LABEL_CATALOG } from "./version-history-drawer-labels";
export { REMOTE_SCREEN_LABEL_CATALOG } from "./remote-screen-labels";
export { CaptionLink, DescriptionList, DESCRIPTION_LABEL_WIDTH, type CaptionLinkProps, type DescriptionItem, type DescriptionListColumns, type DescriptionListHeadingLevel, type DescriptionListLayout, type DescriptionListProps, type DescriptionListSize, type DescriptionListSurface, type DescriptionListVariant, type DescriptionSection } from "./description-list";
export { FactGrid, type FactGridColumns, type FactGridItem, type FactGridProps } from "./fact-grid";
export { PopoverSurface, POPOVER_MOTION } from "./popover-surface";
export { CollapsibleRail, COLLAPSIBLE_RAIL_MS, type CollapsibleRailProps } from "./collapsible-rail";
export {
  SlideOver,
  SlideOverBodySkeleton,
  SlideOverHost,
  createSlideOverSelection,
  useGuardedClose,
  useSlideOverEntered,
  useSlideOverSelection,
  useSlideOverState,
  type SlideOverProps,
  type SlideOverPhase,
  type SlideOverDeferBody,
  type SlideOverBodySkeletonProps,
  type SlideOverHostProps,
  type SlideOverSelection,
  type SlideOverState,
  type GuardedClose,
  type GuardedCloseOptions,
} from "./slide-over";
export { useEscapeCapture, type EscapeCaptureOptions } from "./escape-capture";
export { InlineEditScope, useInlineEdit, type InlineEdit } from "./inline-edit-scope";
export { TabSwitch, TabSwitchPanel, type TabSwitchProps, type TabSwitchPanelProps, type TabSwitchDirection } from "./tab-switch";
export { useMediaQuery, useIsPhone, PHONE_MEDIA_QUERY, DESKTOP_MEDIA_QUERY } from "./use-media-query";
export { AsyncStateTransition, type AsyncSurfaceState, type AsyncStateTransitionProps } from "./async-state-transition";
export { Timeline, type TimelineItem, type TimelineProps, type TimelineLabels, type TimelineTone, type TimelineStepState, type TimelineStepPart, type TimelineFold } from "./timeline";
export { foldSteps, stepFoldBudget, isActiveStepState, pickStepParts, stepStateWithParts, STEP_FOLD_BUDGET, type StepFoldState, type StepFoldInput, type StepFoldGroup, type StepFoldSegment, type StepFoldResult, type StepPartInput } from "./step-fold-model";
export { Reveal, staggerDelay, type RevealProps, type RevealTag } from "./reveal";
export { SuccessCheck, type SuccessCheckProps, type SuccessCheckTone } from "./success-check";
export { EmptyIllustration, type EmptyIllustrationProps, type EmptyIllustrationKind } from "./illustrations";
export { AnimatedNumber, type AnimatedNumberProps } from "./animated-number";
export { Sparkline, sparklinePath, sparklinePaths, type SparklineDomain, type SparklineGeometry, type SparklinePoint, type SparklineProps, type SparklineTone } from "./sparkline";
export { Delta, DELTA_LABEL_CATALOG, StatCard, type DeltaLabels, type DeltaProps, type StatCardLinkArgs, type StatCardProgress, type StatCardProps, type StatCardTone, type StatCardValueVariant } from "./stat-card";
export { StatGrid, statGridDelay, type StatGridColumns, type StatGridProps } from "./stat-grid";
export { Tile, TileGrid, type TileGridProps, type TileProps } from "./tile-grid";
export { usePrefersReducedMotion } from "./use-prefers-reduced-motion";
export { compareIsoWeek, isoWeekOf, isoWeekRange, shiftIsoWeek } from "./iso-week";
// 期间(年 / 季 / 月 / 周 / 日期区间)的值与 URL 串;控件 PeriodPicker 依赖 antd,从 `./antd` 引入。
export { DEFAULT_PERIOD_GRANULARITIES, formatPeriodToken, parsePeriodToken, periodOf, periodStartsAfter, switchPeriodGranularity, type PeriodGranularity, type PeriodValue } from "./period-picker-model";
export { SCHEDULE_CALENDAR_LABEL_CATALOG } from "./schedule-calendar-labels";
export { SplitPane, useMainBand, type SplitPaneMode, type SplitPaneProps } from "./split-pane";
export { SectionNav, SECTION_NAV_LABEL_CATALOG, type SectionNavItem, type SectionNavLabels, type SectionNavLayout, type SectionNavProps, type SectionNavTailProps } from "./section-nav";
export { useScrollSpy, type ScrollSpy, type ScrollSpyMetrics, type UseScrollSpyOptions } from "./use-scroll-spy";
export type { MainBand, UseMainBandOptions } from "./use-main-band";
export { Card, CardHeader, CardBody, markCardHeader, CardFooter, CardAction, CardTitleLink, CardInset, CardInsetScope, CardBleed, CardHeaderActions, useCardInset, type CardInsetAxes, type CardInsetProps, type CardBleedProps, type CardActionProps, type CardClickProps, type CardLinkArgs, type CardTitleLinkProps, type CardHeaderAction, type CardHeaderActionsProps, CardGrid, CardGridItem, cardGridColumnClass, useCardLayout, type CardLayout, type CardOverflow, type CardPhoneSurface, type CardHeaderTitleTag, type CardProps, type CardSize, type CardTone, type CardHeaderProps, type CardBodyProps, type CardFooterProps, type CardFooterAlign, type CardGridProps, type CardGridItemProps, type CardGridResponsiveColumns, type CardGridColumnCount } from "./card";
export { List, ListRow, LIST_LEADING_PX, type ListProps, type ListRowProps, type ListRowAction, type RowAction, type RowActionSelectEvent, type ListRowLinkArgs, type ListRowLeading, type ListLeadingWidth, type ListDotTone, type ListSize } from "./list-row";
export { KeepPreviousFrame, type KeepPreviousFrameProps, type KeepPreviousFrameDim } from "./keep-previous-frame";
export { ChartCard, type ChartCardProps, type ChartCardLabels, type ChartCardState } from "./chart-card";
export { FilterBar, FilterChip, FilterMergeScope, FilterToggleChip, type FilterBarProps, type FilterBarChip, type FilterBarForm, type FilterChipProps, type FilterToggleChipProps } from "./filter-bar";
export { TrailingSlot, TrailingSlotBoundary, TrailingSlotConsume, TrailingSlotScope, type TrailingSlotBoundaryProps, type TrailingSlotProps, type TrailingSlotScopeProps } from "./trailing-slot";
export { RemovablePill, type RemovablePillProps, type PillRemoveReveal } from "./removable-pill";
export { Toolbar, ToolbarField, focusToolbarStart, type ToolbarProps, type ToolbarFieldProps } from "./toolbar";
export { SearchInput, SEARCH_INPUT_DEBOUNCE_MS, SEARCH_INPUT_LABEL_CATALOG, type SearchInputProps, type SearchInputLabels } from "./search-input";
export { ControlSizeBridgeProvider, SizedControls, useControlSizeBridge, type ControlSizeBridge, type ControlSizeBridgeProps } from "./control-size-bridge";
export { DataAsOf, type DataAsOfProps } from "./data-as-of";
export { FreshnessBadge, FRESHNESS_BADGE_LABEL_CATALOG, type FreshnessBadgeProps, type FreshnessBadgeLabels, type FreshnessStatus } from "./freshness-badge";
export { formatDataAsOf, type DataAsOfLabels, type DataAsOfText, type FormatDataAsOfOptions } from "./data-as-of-format";
export { DataRegion, DataRegionSkeleton, resolveDataRegionPhase, type DataRegionProps, type DataRegionState, type DataRegionPhase } from "./data-region";
export { usePresenceList, type PresenceEntry, type UsePresenceListOptions } from "./use-presence-list";
export { Money, type MoneyProps, type MoneySign } from "./money";
export { Quantity, type QuantityProps } from "./quantity";
export { ConfirmAction, ConfirmFacts, ConfirmLines, type ConfirmActionProps, type ConfirmActionLabels, type ConfirmActionSize, type ConfirmActionText, type ConfirmFactsProps, type ConfirmLinesColumn, type ConfirmLinesProps } from "./confirm-action";
export { CONFIRM_IMPACT_GROUP_LIMIT, type ConfirmImpact, type ConfirmImpactCount, type ConfirmImpactGroup, type ConfirmImpactLink } from "./confirm-impact";
export { StatusBadge, STATUS_KIND, registerStatusCatalog, statusKindOf, defineStatusMap, type StatusBadgeProps, type StatusKind, type StatusBadgeLabelsProps, type StatusBadgeMapProps, type StatusMap, type StatusMapEntry, type StatusTone } from "./status-badge";
export { useNativeFilePicker, type NativeFilePicker, type NativeFilePickerOptions } from "./use-native-file-picker";
export { Skeleton, type SkeletonProps, type SkeletonRadius, type SkeletonShape } from "./skeleton";
export { PendingLabel, type PendingLabelProps } from "./pending-label";
export type { PendingLabelLabels } from "./pending-label-labels";
export { SkeletonDelayProvider, useSkeletonDelay, type SkeletonDelayProviderProps } from "./skeleton-delay";
export { useDelayedFlag, DELAYED_FLAG_DEFAULT_MS } from "./use-delayed-flag";
export { useDebouncedValue } from "./use-debounced-value";
export { MetricValue, METRIC_VALUE_LABEL_CATALOG, type MetricFormat, type MetricSense, type MetricThresholds, type MetricValueLabels, type MetricValueProps } from "./metric-value";
export { SourceLine, SOURCE_LINE_LABEL_CATALOG, type SourceLineLabels, type SourceLineProps } from "./source-line";
export { ProgressBar, StackBar, formatProgressPercent, type ProgressBarProps, type ProgressBarTween, type ProgressMarker, type StackBarProps, type ProgressSegment, type ProgressTone, type ProgressValueInfo } from "./progress-bar";
export { ProgressList, type ProgressListColumns, type ProgressListItem, type ProgressListLabels, type ProgressListProps, type ProgressListRate, type ProgressListSize, type ProgressListStatus, type ProgressListValueDisplay, type ProgressRowText } from "./progress-list";
export { PROGRESS_LIST_LABEL_CATALOG } from "./progress-list-labels";
export { CopyButton, type CopyButtonProps, type CopyButtonLabels } from "./copy-button";
export { CodeBlock, type CodeBlockCopy, type CodeBlockOverflow, type CodeBlockProps } from "./code-block";
export { CopySelectDialog, type CopySelectDialogProps, type CopySelectLabels } from "./copy-select-dialog";
export { copyText } from "./copy-text";
export { useCopyText, type CopyFallback, type UseCopyTextOptions, type UseCopyTextResult } from "./use-copy-text";
export { Stepper, stepState, type StepperProps, type StepItem, type StepState, type StepperLabels, type StepperSize } from "./stepper";
export { SLIDE_OVER_SIZES, type SlideOverSize } from "./slide-over-parts";
export { CompactLayoutProvider, useCompactLayout, useCompactLayoutState, useCompactContainer, useOverlayCompact, isCompactWidth, type CompactLayoutProviderProps, type CompactContainer, type CompactContainerOptions } from "./use-compact-layout";
export { SimulatedViewportProvider, useSimulatedViewportWidth, useSimulatedPhone, type SimulatedViewportProviderProps } from "./simulated-viewport";
export { ExitCollapse, useExitCollapseMotion, type ExitCollapseProps } from "./exit-collapse";
export { RepeatableRows, type RepeatableRowRender, type RepeatableRowsAddApi, type RepeatableRowsLabels, type RepeatableRowsProps, type RepeatableRowsWrap, type RepeatableRowsLayout, type RepeatableRowsLabelMode, type RepeatableRowsMotion } from "./repeatable-rows";
export { ValueSwap, useSwapSequence, type SwapElementProps, type SwapPhase, type SwapSequenceResult, type UseSwapSequenceOptions, type ValueSwapKey, type ValueSwapProps } from "./value-swap";
export { KeyedCrossfade, type KeyedCrossfadeKey, type KeyedCrossfadeProps } from "./keyed-crossfade";
export { useFlipLayout, type FlipLayoutOptions } from "./use-flip-layout";
export { useStickyStuck } from "./use-sticky-stuck";
export { useElementSize, readElementSize, type ElementSize, type ElementSizeBox, type UseElementSizeOptions, type UseElementSizeSelectOptions } from "./use-element-size";
export { nearestScrollContainer, isScrollContainer } from "./scroll-container";
export { useGeolocation, geolocationFailureOf, type GeolocationFix, type GeolocationFailure, type GeolocationModel, type GeolocationPhase, type UseGeolocationOptions } from "./use-geolocation";
export type { TabListAnchor, TabListBleed, TabListLabels, TabListLayout, TabListOrientation, TabListOverflow, TabListSize, TabListVerticalAt } from "./tabs";
export type { ControlTestIdProps } from "./field";
export { markSiblingsInert, INERT_KEEP_SELECTOR, type MarkSiblingsInertOptions } from "./inert-siblings";
export * from "./label-catalogs";
export * from "./reveal-exports";
export * from "./overlay-exports";
export * from "./designer-exports";
export { LayerBoundary } from "./layer-boundary";
export { HighlightText, HIGHLIGHT_HIT_CLASS, type HighlightTextProps, type HighlightTextSubject } from "./highlight-text";
export { LoadMore, type LoadMoreFooterProps, type LoadMoreLabels, type LoadMoreListProps, type LoadMoreProps } from "./load-more";
export { LOAD_MORE_LABEL_CATALOG } from "./load-more-labels";
