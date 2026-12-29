"use client";

/**
 * `PlateInput` 框内的小部件:省份格(牵引车与挂车共用)、尾字格、「+挂车」、挂车一段(省份 + 输入框 / 只读文字 + 挂 / 超 + 编辑态 ×)。
 * 尾字格、「+挂车」与可编辑挂车一段在编辑态(聚焦)出现;非编辑态有挂车(且未收起)时只读展示挂车一段,放在 antd 后缀槽里。
 * 按钮按下不抢焦点(鼠标操作焦点留在输入框);点击不冒泡到 antd 前后缀根(根的点击会把焦点拉回主输入框)。
 */

import { useRef, type ChangeEvent, type FocusEvent, type KeyboardEvent, type MouseEvent, type Ref } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import { isImeKeyEvent } from "../primitives/ime";
import { partId } from "../primitives/test-id";
import { DEFAULT_TRAILER_KIND, type TrailerDraft } from "./plate-input-draft";
import type { PlateInputLabels } from "./plate-input-labels";

/** 省份格:与输入文字同字号行高,右侧一条细分隔线;不另占一格宽度。完整字面量,Tailwind 才扫得到。 */
const PROVINCE_BUTTON_CLASS =
  "inline-flex h-full cursor-pointer items-center border-0 border-e border-solid border-ink/15 bg-transparent p-0 pe-1 [font:inherit] text-ink disabled:cursor-not-allowed disabled:text-ink-faint";
/**
 * 尾部的小按钮(尾字格、挂 / 超、×):同字号、无边框。触屏(粗指针)下 `easy-hit` 把命中区补到 44px(透明 ::after,不占流),
 * 横向内边距加宽到 px-2 把相邻按钮的命中区分开;高度不变,尾部只在浮起的编辑态出现,排版不动。
 */
const TAIL_BUTTON_CLASS =
  "easy-hit inline-flex h-full cursor-pointer items-center border-0 bg-transparent p-0 px-0.5 pointer-coarse:px-2 [font:inherit] text-ink hover:text-primary focus-visible:outline-2 focus-visible:outline-primary";
/** 尾部区:左侧一条细分隔线。 */
const TAIL_CLASS = "inline-flex h-full items-center gap-0.5 border-0 border-s border-solid border-ink/15 ps-1";
/** 「+挂车」:链接色。 */
const ADD_CLASS =
  "easy-hit inline-flex h-full cursor-pointer items-center whitespace-nowrap border-0 bg-transparent p-0 px-0.5 [font:inherit] text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary";
/** 挂车输入框:定宽放下 5 位(省份与尾字各自成格),样式随主输入框。 */
const TRAILER_INPUT_CLASS = "m-0 w-[6.5ch] min-w-0 border-0 bg-transparent p-0 [font:inherit] text-ink outline-none";
/** 行高 1:库的原生字段重置(无层,`font: inherit`)与触屏 16px 字号会让继承的行高撑高控件盒;行内样式压过它们。 */
const TRAILER_INPUT_STYLE = { lineHeight: 1 } as const;

const keepFocus = (event: MouseEvent) => event.preventDefault();
const stop = (event: MouseEvent) => event.stopPropagation();
const noop = () => {};

export interface ProvinceButtonProps {
  province: string;
  labels: PlateInputLabels;
  /** 读屏名(缺省「选择省份」)。 */
  label?: string;
  disabled?: boolean;
  readOnly?: boolean;
  open: boolean;
  panelId: string;
  /** `keyboard`:回车 / 空格打开(焦点进面板);鼠标点开时焦点留在输入框。 */
  onToggle: (keyboard: boolean) => void;
  /** data-part:牵引车 `plate-province`,挂车 `plate-trailer-province`。 */
  part: "plate-province" | "plate-trailer-province";
  testId?: string;
}

export function PlateProvinceButton({ province, labels, label = labels.pickProvince, disabled, readOnly, open, panelId, onToggle, part, testId }: ProvinceButtonProps) {
  const text = province || labels.province;
  const tone = !province || disabled ? "text-ink-faint" : "";
  if (readOnly) {
    return (
      <span className={`${PROVINCE_BUTTON_CLASS} ${tone} cursor-default`} data-part={part} data-test-id={testId}>
        {text}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${PROVINCE_BUTTON_CLASS} ${part === "plate-trailer-province" ? "easy-hit" : ""} ${tone}`}
      aria-label={province ? `${label}:${province}` : label}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      disabled={disabled}
      onMouseDown={keepFocus}
      onClick={(event) => {
        // antd 前后缀根的点击会聚焦主输入框:面板开着时不让它顺带弹出候选。
        event.stopPropagation();
        onToggle(event.detail === 0);
      }}
      data-part={part}
      data-test-id={testId}
    >
      {text}
    </button>
  );
}

export interface PlateTrailerReadOnlyProps {
  trailer: TrailerDraft;
  labels: PlateInputLabels;
  readOnly: true;
  disabled?: boolean;
  testId?: string;
}

interface TrailerSegmentEditProps {
  trailer: TrailerDraft;
  labels: PlateInputLabels;
  readOnly?: false;
  disabled?: boolean;
  /** 挂车省份面板开着。 */
  provinceOpen: boolean;
  panelId: string;
  onProvince: (keyboard: boolean) => void;
  /** 输入框文字变了;`composing` 时只记草稿。 */
  onText: (raw: string, composing: boolean) => void;
  onToggleKind: () => void;
  onRemove: () => void;
  inputRef: Ref<HTMLInputElement>;
  /** 挂车输入框失焦(宿主 `onBlur` 校验用)。 */
  onTrailerBlur: (event: FocusEvent<HTMLInputElement>) => void;
  testId?: string;
}

export type TrailerSegmentProps = PlateTrailerReadOnlyProps | TrailerSegmentEditProps;

/** 挂车一段:省份格 + 输入框 / 只读文字 + 挂 / 超(+ 编辑态 ×)。空输入框里退格 = 删掉挂车。 */
export function TrailerSegment(props: TrailerSegmentProps) {
  const { trailer, labels, testId, disabled } = props;
  const composing = useRef(false);
  if (props.readOnly) {
    const tone = disabled ? "text-ink-faint" : "text-ink";
    return (
      <span className={`${TAIL_CLASS} ${tone}`} data-part="plate-trailer">
        <PlateProvinceButton
          province={trailer.province}
          labels={labels}
          label={labels.trailerProvince}
          disabled={disabled}
          readOnly
          open={false}
          panelId=""
          onToggle={noop}
          part="plate-trailer-province"
          testId={partId(testId, "trailer-province")}
        />
        <span className={`whitespace-nowrap [font:inherit] ${tone}`} data-part="plate-trailer-input" data-test-id={partId(testId, "trailer")}>
          {trailer.body}
        </span>
        {trailer.kind ? (
          <span className={`inline-flex h-full items-center [font:inherit] ${tone}`} data-part="plate-trailer-kind" data-test-id={partId(testId, "trailer-kind")}>
            {trailer.kind}
          </span>
        ) : null}
      </span>
    );
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composing.current || isImeKeyEvent(event.nativeEvent)) return;
    if (event.key === "Backspace" && event.currentTarget.value === "") {
      event.preventDefault();
      props.onRemove();
    }
  };
  return (
    <span className="inline-flex h-full items-center gap-0.5" data-part="plate-trailer" onClick={stop}>
      <PlateProvinceButton
        province={trailer.province}
        labels={labels}
        label={labels.trailerProvince}
        open={props.provinceOpen}
        panelId={props.panelId}
        onToggle={props.onProvince}
        part="plate-trailer-province"
        testId={partId(testId, "trailer-province")}
      />
      <input
        ref={props.inputRef}
        className={TRAILER_INPUT_CLASS}
        style={TRAILER_INPUT_STYLE}
        value={trailer.body}
        aria-label={labels.trailer}
        autoComplete={inputAutoComplete(undefined, undefined)}
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(event: ChangeEvent<HTMLInputElement>) => props.onText(event.target.value, composing.current)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(event) => {
          composing.current = false;
          props.onText(event.currentTarget.value, false);
        }}
        onKeyDown={onKeyDown}
        onBlur={props.onTrailerBlur}
        data-part="plate-trailer-input"
        data-test-id={partId(testId, "trailer")}
      />
      <button
        type="button"
        className={`${TAIL_BUTTON_CLASS} ${trailer.kind ? "" : "text-ink-faint"}`}
        aria-label={`${labels.trailerKind}:${trailer.kind || DEFAULT_TRAILER_KIND}`}
        onMouseDown={keepFocus}
        onClick={props.onToggleKind}
        data-part="plate-trailer-kind"
        data-test-id={partId(testId, "trailer-kind")}
      >
        {trailer.kind || DEFAULT_TRAILER_KIND}
      </button>
      <button
        type="button"
        className={`${TAIL_BUTTON_CLASS} text-ink-soft`}
        aria-label={labels.removeTrailer}
        title={labels.removeTrailer}
        onMouseDown={keepFocus}
        onClick={props.onRemove}
        data-part="plate-trailer-remove"
        data-test-id={partId(testId, "trailer-remove")}
      >
        ×
      </button>
    </span>
  );
}

export interface PlateTailProps extends Omit<TrailerSegmentEditProps, "trailer" | "provinceOpen" | "onProvince" | "panelId" | "readOnly" | "disabled"> {
  trailer: TrailerDraft | null;
  /** 主车牌当前尾字(没有为 "")。 */
  suffix: string;
  suffixOpen: boolean;
  suffixPanelId: string;
  onSuffix: (keyboard: boolean) => void;
  /** 显示「+挂车」(主车牌合格且还没有挂车)。 */
  canAddTrailer: boolean;
  onAddTrailer: () => void;
  trailerProvinceOpen: boolean;
  provincePanelId: string;
  onTrailerProvince: (keyboard: boolean) => void;
}

/** 编辑态尾部:尾字格,然后「+挂车」或挂车一段。 */
export function PlateTail(props: PlateTailProps) {
  const { labels, suffix, trailer, testId } = props;
  return (
    <span className={TAIL_CLASS} data-part="plate-tail" onClick={stop}>
      <button
        type="button"
        className={`${TAIL_BUTTON_CLASS} ${suffix ? "" : "text-ink-faint"}`}
        aria-label={suffix ? `${labels.pickSuffix}:${suffix}` : labels.pickSuffix}
        title={labels.pickSuffix}
        aria-haspopup="listbox"
        aria-expanded={props.suffixOpen}
        aria-controls={props.suffixOpen ? props.suffixPanelId : undefined}
        onMouseDown={keepFocus}
        onClick={(event) => props.onSuffix(event.detail === 0)}
        data-part="plate-suffix"
        data-test-id={partId(testId, "suffix")}
      >
        {suffix || labels.suffix}
      </button>
      {trailer ? (
        <TrailerSegment {...props} trailer={trailer} provinceOpen={props.trailerProvinceOpen} panelId={props.provincePanelId} onProvince={props.onTrailerProvince} />
      ) : props.canAddTrailer ? (
        <button
          type="button"
          className={ADD_CLASS}
          aria-label={labels.addTrailer}
          title={labels.addTrailer}
          onMouseDown={keepFocus}
          onClick={props.onAddTrailer}
          data-part="plate-add-trailer"
          data-test-id={partId(testId, "add-trailer")}
        >
          +{labels.addTrailerText}
        </button>
      ) : null}
    </span>
  );
}
