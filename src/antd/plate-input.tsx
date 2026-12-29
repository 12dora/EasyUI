"use client";

/**
 * `PlateInput` / `FieldPlate`:大陆车牌输入,外观就是一个标准宽度的输入框 —— 框内左侧一个紧凑的省份格(点开省份面板,常用在前),
 * 其余(发牌机关字母 + 5 / 6 位,新能源按位数自动认)在同一个输入框里打。
 * 直接打 / 粘贴带省份的整串(「京A12345」)也行:开头的省份字自动落进省份格。空输入框里按退格清掉省份。
 * 编辑态(聚焦)框内右端多出:尾字格(点开选 挂 / 超,不用输入法;学 / 警 / 港 / 澳 照样可打)、主车牌合格且没有挂车时「+挂车」;
 * 点「+挂车」出挂车一段(省份格缺省同牵引车 + 输入框 + 挂 / 超 + ×)。主输入框里打 `/` 或粘贴一整对也拆进挂车一段。
 * 值仍是一个字符串「<牵引车>/<挂车>」;已有挂车的值聚焦即两段都填好。
 * 候选(`options`,宿主给的历史车牌)聚焦即列出、打字时按规范写法筛,↑ / ↓ / 回车选,Esc 关(全库层栈)。
 *
 * 值是规范写法的字符串(`plateText`;规则只在 `src/plate/plate.ts`,本文件不含任何车牌规则,也不接受宿主另给规范写法)。
 * 打字时按键不改写输入框(只以大写显示,输入法组字中不处理),失焦后显示规范写法。格式检查交给宿主 `FormField rules={[plateRule()]}`。
 * 窄格子:「牵引车 + 挂车」放不下时,显示态挂车收成「+挂」(完整车牌在 `title` 与读屏名),编辑态控件浮成一层原位加宽、原位留占位,排版不动(plate-input-fit.ts)。
 * 尺寸:跟随 `size` / Field / `ControlSizeProvider`;半高 2xs(`FieldStack` 表格格子)与 `FieldInput` 同盒(`easy-size-2xs`)。
 * 省份 / 尾字面板与候选是锚定浮层(手机同为浮层,库内没有 antd-mobile 底部面板)。省份格、尾字格、「+挂车」与挂车一段都可 Tab 到(回车 / 空格操作),
 * 输入框里 Alt+↓ 打开省份面板,面板内方向键移动、回车选中,选中或 Esc 后焦点回到输入框(见 plate-province-panel.tsx)。输入法组字中(含 Safari 上屏后的 229 键)的按键一律不处理。
 *
 *   <FormField name="plate" label="车牌" rules={[plateRule()]}>
 *     <FieldPlate options={recentPlates} placeholder="车牌号" />
 *   </FormField>
 */

import { Input, type InputRef } from "antd";
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CompositionEvent,
  type FocusEvent,
  type FocusEventHandler,
  type KeyboardEvent,
  type Ref,
} from "react";

import { inputAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { isPlate, plateSuffixOf, plateText, PLATE_MAX_LENGTH, PLATE_TRAILER_SUFFIXES, splitPlate, splitTrailer } from "../plate/plate";
import { isImeKeyEvent } from "../primitives/ime";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import type { FieldFocusHandle } from "./field-focus-handle";
import { halfHeightRootClass, OwnControlSize, useHalfHeight } from "./field-half-height";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { draftOf, draftValue, newTrailer, toggledKind, tractorText, typedMain, typedTrailerBox, withinCap, withSuffix, type PlateDraft } from "./plate-input-draft";
import { PLATE_INPUT_LABEL_CATALOG, type PlateInputLabels } from "./plate-input-labels";
import { usePlateFit } from "./plate-input-fit";
import { CandidateList, filterCandidates, useCandidates } from "./plate-input-candidates";
import { PlateProvinceButton, PlateTail, TrailerSegment } from "./plate-input-parts";
import { ProvincePanel, SuffixPanel, type ProvincePanelCloseReason } from "./plate-province-panel";

export interface PlateInputProps extends Omit<AntdFieldOwnProps, "status"> {
  /** 规范写法的车牌;`null` 视同空。 */
  value?: string | null;
  /** 收到规范写法的字符串(不是事件);每次有效输入都回调,组字中不回调。 */
  onChange?: (value: string) => void;
  /** 候选车牌(历史 / 常用,宿主给,按给的顺序):聚焦列出,打字时筛。 */
  options?: readonly string[];
  /** 省份面板的常用省份(排在最前),缺省 `DEFAULT_FREQUENT_PROVINCES`。 */
  frequentProvinces?: readonly string[];
  /** 选中一条候选(规范写法);之后 `onChange` 仍以同一值触发。 */
  onSelect?: (value: string) => void;
  /** 占位文字,宜短(如「车牌号」)。 */
  placeholder?: string;
  /** 缺省 `"off"`(不弹浏览器输入历史);显式值原样生效。 */
  autoComplete?: string;
  disabled?: boolean;
  /** 只读:无边框展示,省份格不可点,没有尾字格与「+挂车」。 */
  readOnly?: boolean;
  /** 输入上限(含省份),缺省 `PLATE_MAX_LENGTH`(20)。 */
  maxLength?: number;
  status?: "" | "error" | "warning";
  onFocus?: FocusEventHandler<HTMLInputElement>;
  /** `FormField validateTrigger="onBlur"` 靠它校验(主输入框失焦、挂车输入框失焦离开控件时)。 */
  onBlur?: FocusEventHandler<HTMLInputElement>;
  /** 焦点句柄(`form.scrollToField(name, { focus: true })` 聚焦到输入框)。 */
  ref?: Ref<FieldFocusHandle>;
  className?: string;
  "aria-label"?: string;
  /** 缺省取 `PLATE_INPUT_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<PlateInputLabels>;
  locale?: UiLocale;
}

/** 输入文字:受控按 `value` 这个键判(Form.Item 总会传),非受控自管。 */
function useValue(props: PlateInputProps) {
  const [own, setOwn] = useState("");
  const controlled = "value" in props;
  const text = controlled ? (props.value ?? "") : own;
  const emit = (next: string) => {
    if (next === text) return;
    if (!controlled) setOwn(next);
    props.onChange?.(next);
  };
  return { text, emit };
}

/**
 * 编辑中的草稿(牵引车 + 挂车一段;按键只转大写,其余原样)。外部改了值(与草稿的值不同,如选司机带出车牌)就按新值重拆;
 * `reset` 把草稿换成当前值的拆分(离开控件时)。
 */
function useDraft(text: string) {
  const [draft, setDraft] = useState<PlateDraft>(() => draftOf(text));
  const [synced, setSynced] = useState(text);
  if (text !== synced) {
    setSynced(text);
    if (draftValue(draft) !== plateText(text)) setDraft(draftOf(text));
  }
  return { draft, setDraft, reset: () => setDraft(draftOf(text)) };
}

/** 输入框与外层节点的 ref:外层(antd 前后缀根)当浮层锚点与滚动定位节点;另有挂车输入框。 */
function useInputRefs(ref: Ref<FieldFocusHandle> | undefined) {
  const input = useRef<InputRef | null>(null);
  const root = useRef<HTMLElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const trailer = useRef<HTMLInputElement | null>(null);
  const setInput = useCallback((instance: InputRef | null) => {
    input.current = instance;
    root.current = instance?.nativeElement ?? null;
    field.current = instance?.input ?? null;
  }, []);
  useImperativeHandle(
    ref,
    () => ({
      focus: () => input.current?.focus(),
      blur: () => input.current?.blur(),
      get nativeElement() {
        return root.current;
      },
    }),
    [],
  );
  return { input, root, field, trailer, setInput };
}

/** 一个字格面板(省份 / 尾字)的开合:`focusOnOpen` 记录是不是键盘打开的。 */
function useCharPanel() {
  const [open, setOpen] = useState(false);
  const [focusOnOpen, setFocusOnOpen] = useState(false);
  const panelId = useId();
  const show = (keyboard: boolean) => {
    setFocusOnOpen(keyboard);
    setOpen(true);
  };
  const contains = (node: Node) => Boolean(document.getElementById(panelId)?.contains(node));
  return { open, setOpen, focusOnOpen, panelId, show, contains };
}

/** 渲染后把焦点放到主输入框 / 挂车输入框(挂车一段刚出现时节点还不在)。 */
function useFocusAfterRender(refs: ReturnType<typeof useInputRefs>) {
  const pending = useRef<"main" | "trailer" | null>(null);
  useLayoutEffect(() => {
    const target = pending.current;
    if (!target) return;
    pending.current = null;
    if (target === "trailer") refs.trailer.current?.focus();
    else refs.input.current?.focus();
  });
  return (target: "main" | "trailer") => {
    pending.current = target;
  };
}

/**
 * 编辑态里焦点落到了页面上(外部改值 / `resetFields` 把挂车一段卸掉时,焦点随节点消失,不一定有 focusout):交还主输入框,
 * 控件不会停在没有焦点的浮起态;之后离开照常收回。
 */
function useKeepFocus(active: boolean, refs: ReturnType<typeof useInputRefs>) {
  useLayoutEffect(() => {
    if (!active) return;
    const current = document.activeElement;
    if (current === null || current === document.body) refs.input.current?.focus();
  });
}

/** 焦点在控件内(根节点或它的面板)进出:原生 focusin / focusout(antd 不给根节点焦点事件)。 */
function useFocusWithin(root: { current: HTMLElement | null }, handlers: { inside: (node: EventTarget | null) => boolean; enter: () => void; leave: () => void }) {
  const latest = useRef(handlers);
  latest.current = handlers;
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const enter = () => latest.current.enter();
    const out = (event: globalThis.FocusEvent) => {
      if (!latest.current.inside(event.relatedTarget)) latest.current.leave();
    };
    node.addEventListener("focusin", enter);
    node.addEventListener("focusout", out);
    return () => {
      node.removeEventListener("focusin", enter);
      node.removeEventListener("focusout", out);
    };
  }, [root]);
}

/**
 * 受控改写后光标留在原处:提交前记下正在打字的输入框与选区;渲染后框里的字与打进来的不同(转大写 / 整次不收)时,
 * 按长度差把选区放回(等长改写不动,被拒的输入退回到插入前)。焦点已移走的不管。
 */
function useCaretKeeper(root: { current: HTMLElement | null }) {
  const pending = useRef<{ el: HTMLInputElement; raw: string; start: number; end: number } | null>(null);
  useLayoutEffect(() => {
    const saved = pending.current;
    pending.current = null;
    if (!saved || document.activeElement !== saved.el || saved.el.value === saved.raw) return;
    const shift = saved.raw.length - saved.el.value.length;
    const place = (at: number) => Math.max(0, Math.min(saved.el.value.length, at - shift));
    saved.el.setSelectionRange(place(saved.start), place(saved.end));
  });
  return () => {
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement) || !root.current?.contains(el)) return;
    pending.current = { el, raw: el.value, start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length };
  };
}

/** 草稿 + 候选 + 面板 + 焦点的状态(组件本身只管渲染)。 */
function usePlateCore(props: PlateInputProps, refs: ReturnType<typeof useInputRefs>) {
  const { text, emit } = useValue(props);
  const { draft, setDraft, reset } = useDraft(text);
  const province = useCharPanel();
  const [target, setTarget] = useState<"tractor" | "trailer">("tractor");
  const suffix = useCharPanel();
  const editable = !props.disabled && !props.readOnly;
  // 焦点在控件内(编辑态:窄格子里浮起,见 plate-input-fit.ts)。
  const [active, setActive] = useState(false);
  // 本次聚焦后打过字才筛候选(聚焦即列出全部,便于换一辆常用车)。
  const [filtering, setFiltering] = useState(false);
  const items = useMemo(() => filterCandidates(props.options, draft, filtering), [props.options, draft, filtering]);
  const focusAfter = useFocusAfterRender(refs);
  const keepCaret = useCaretKeeper(refs.root);
  const maxLength = props.maxLength ?? PLATE_MAX_LENGTH;
  // 所有编辑(打字、粘贴、上屏、面板、候选)的唯一入口:与已提交的值(`text`,不受组字中间态影响)比,超出长度上限的
  // 整次不收,框里退回已提交的值。输入框不设原生 maxLength:粘贴的整段先到这里判,不被浏览器先截断。
  const fits = (next: PlateDraft, emitted: string) => withinCap(draftOf(text), next, maxLength, emitted);
  const commit = (next: PlateDraft) => {
    keepCaret();
    if (!fits(next, draftValue(next))) {
      setDraft(draftOf(text));
      return;
    }
    setDraft(next);
    emit(draftValue(next));
  };
  const pickCandidate = (value: string) => {
    const next = plateText(value);
    if (!fits(draftOf(next), next)) return candidates.hide();
    setDraft(draftOf(next));
    emit(next);
    candidates.hide();
    props.onSelect?.(next);
  };
  const candidates = useCandidates(items, pickCandidate, editable && !province.open && !suffix.open);
  const leave = () => {
    setActive(false);
    setFiltering(false);
    candidates.hide();
    reset();
    province.setOpen(false);
    suffix.setOpen(false);
  };
  const inside = (node: EventTarget | null) => node instanceof Node && (Boolean(refs.root.current?.contains(node)) || province.contains(node) || suffix.contains(node));
  useFocusWithin(refs.root, { inside, enter: () => setActive(true), leave });
  useKeepFocus(active, refs);
  const editing = editable && (active || province.open || suffix.open);
  return { text, draft, setDraft, commit, items, candidates, province, target, setTarget, suffix, editable, editing, filtering, setFiltering, focusAfter, leave, pickCandidate };
}

type PlateCore = ReturnType<typeof usePlateCore>;

/** 省份面板(牵引车 / 挂车共用一个,`target` 记给谁选)。 */
function useProvinceActions(core: PlateCore) {
  const { draft, province, candidates } = core;
  const toggle = (target: "tractor" | "trailer", keyboard: boolean) => {
    if (province.open && core.target === target) return province.setOpen(false);
    candidates.hide();
    core.suffix.setOpen(false);
    core.setTarget(target);
    province.show(keyboard);
  };
  const pick = (value: string) => {
    province.setOpen(false);
    if (core.target === "trailer" && draft.trailer) {
      core.commit({ ...draft, trailer: { ...draft.trailer, province: value } });
      core.focusAfter("trailer");
      return;
    }
    core.commit({ ...draft, province: value });
    core.focusAfter("main");
    candidates.show();
  };
  const close = (reason: ProvincePanelCloseReason) => {
    province.setOpen(false);
    if (reason === "escape") core.focusAfter(core.target === "trailer" && draft.trailer ? "trailer" : "main");
    else if (reason === "leave") core.leave();
  };
  return { toggle, pick, close, current: core.target === "trailer" ? (draft.trailer?.province ?? "") : draft.province };
}

/** 尾部:尾字面板、「+挂车」、挂车一段的输入 / 切换 / 删除。 */
function useTailActions(core: PlateCore) {
  const { draft, suffix, candidates } = core;
  const toggleSuffix = (keyboard: boolean) => {
    if (suffix.open) return suffix.setOpen(false);
    candidates.hide();
    core.province.setOpen(false);
    suffix.show(keyboard);
  };
  const pickSuffix = (value: string) => {
    suffix.setOpen(false);
    core.commit(withSuffix(draft, value));
    core.focusAfter("main");
  };
  const closeSuffix = (reason: ProvincePanelCloseReason) => {
    suffix.setOpen(false);
    if (reason === "escape") core.focusAfter("main");
    else if (reason === "leave") core.leave();
  };
  const addTrailer = () => {
    core.commit({ ...draft, trailer: newTrailer(draft.province) });
    core.focusAfter("trailer");
  };
  const removeTrailer = () => {
    core.commit({ ...draft, trailer: null });
    core.focusAfter("main");
  };
  const toggleKind = () => {
    if (draft.trailer) core.commit({ ...draft, trailer: { ...draft.trailer, kind: toggledKind(draft.trailer.kind) } });
  };
  const trailerText = (raw: string, composing: boolean) => {
    if (!draft.trailer) return;
    if (composing) core.setDraft({ ...draft, trailer: { ...draft.trailer, body: raw } });
    else core.commit(typedTrailerBox(draft, raw));
  };
  return { toggleSuffix, pickSuffix, closeSuffix, addTrailer, removeTrailer, toggleKind, trailerText };
}

/** 主输入框事件:组字中只记草稿,上屏后处理;组字按键一律不处理;空框退格清省份;Alt+↓ 打开省份面板;打出 `/` 拆进挂车一段。 */
function useInputHandlers(props: PlateInputProps, core: PlateCore, toggleProvince: (target: "tractor", keyboard: boolean) => void) {
  const composing = useRef(false);
  const { draft } = core;
  const typed = (raw: string) => {
    const next = typedMain(draft, raw);
    core.commit(next.draft);
    core.setFiltering(true);
    if (next.split) core.focusAfter("trailer");
    else core.candidates.show();
  };
  const clearsProvince = (event: KeyboardEvent<HTMLInputElement>) => event.key === "Backspace" && draft.rest === "" && draft.province !== "" && core.editable;
  const opensProvince = (event: KeyboardEvent<HTMLInputElement>) => event.key === "ArrowDown" && event.altKey && core.editable;
  return {
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      if (composing.current) core.setDraft({ ...draft, rest: event.target.value });
      else typed(event.target.value);
    },
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => {
      composing.current = false;
      typed(event.currentTarget.value);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (composing.current || isImeKeyEvent(event.nativeEvent)) return;
      if (opensProvince(event)) {
        event.preventDefault();
        toggleProvince("tractor", true);
      } else if (clearsProvince(event)) {
        event.preventDefault();
        core.commit({ ...draft, province: "", rest: "" });
      } else core.candidates.onKeyDown(event);
    },
    onFocus: (event: FocusEvent<HTMLInputElement>) => {
      core.setFiltering(false);
      if (!core.province.open && !core.suffix.open) core.candidates.show();
      props.onFocus?.(event);
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      core.candidates.hide();
      props.onBlur?.(event);
    },
  };
}

/** 组合框读屏属性(输入框是 combobox,候选是 listbox)。 */
function comboboxAttrs(listId: string, open: boolean, active: number) {
  return {
    role: "combobox",
    "aria-autocomplete": "list" as const,
    "aria-expanded": open,
    "aria-controls": open ? listId : undefined,
    "aria-activedescendant": open && active >= 0 ? `${listId}-${active}` : undefined,
  };
}

/** Field 连线(id / aria / 错误态 / 尺寸)+ 半高根类(同 `FieldInput`:控件自带 size → Field → FieldGroup / ControlSizeProvider)。 */
function usePlateWiring(props: PlateInputProps) {
  const wired = useAntdFieldProps({ ...props, status: props.status });
  const half = useHalfHeight();
  return {
    ...wired,
    id: typeof props.id === "string" ? props.id : wired.id,
    // 块级盒:在普通块容器里不按文字基线排,聚焦浮起时原位的占位也同为块级,行高不变。
    rootClassName: halfHeightRootClass(half, "easy-plate-input flex"),
    variant: props.readOnly ? ("borderless" as const) : undefined,
  };
}

/** 显示态按值拆:有挂车时同编辑态拆成牵引车 + 挂车,其余按单块原样。 */
function displayOf(text: string): PlateDraft {
  return splitTrailer(text).kind ? draftOf(text) : { ...splitPlate(text), trailer: null };
}

/** 状态、动作与窄格子排版接在一起(组件本身只管渲染)。 */
function usePlateInput(props: PlateInputProps) {
  const labels = useDefaultLabels(PLATE_INPUT_LABEL_CATALOG, props.labels, props.locale);
  const wired = usePlateWiring(props);
  const refs = useInputRefs(props.ref);
  const core = usePlateCore(props, refs);
  const provinces = useProvinceActions(core);
  const tail = useTailActions(core);
  const handlers = useInputHandlers(props, core, provinces.toggle);
  const { draft, editing } = core;
  const shown = editing ? draft : displayOf(core.text);
  const suffix = plateSuffixOf(tractorText(draft));
  // 主车牌本身以挂车尾字结尾(单块挂车牌)时不再提供「+挂车」。
  const canAddTrailer = !draft.trailer && isPlate(tractorText(draft)) && !(PLATE_TRAILER_SUFFIXES as readonly string[]).includes(suffix);
  const fit = usePlateFit({
    root: refs.root,
    input: refs.field,
    full: plateText(core.text),
    province: shown.province,
    rest: shown.rest,
    editing,
    rootClassName: wired.rootClassName,
    "aria-label": props["aria-label"],
    layout: editing ? `${suffix}|${draft.trailer ? `${draft.trailer.province}${draft.trailer.kind}` : canAddTrailer ? "+" : ""}` : "",
  });
  return { labels, wired, refs, core, provinces, tail, handlers, shown, suffix, canAddTrailer, fit };
}

type PlateInputModel = ReturnType<typeof usePlateInput>;

/** 编辑态尾部(尾字格、「+挂车」/ 挂车一段);非编辑态有挂车且未收起时只读展示挂车一段。 */
function tailOf(props: PlateInputProps, model: PlateInputModel) {
  const { core, tail, provinces, labels, refs, shown, fit } = model;
  if (!core.editing) {
    if (!shown.trailer || fit.input["data-plate-display"] === "compact") return undefined;
    return <TrailerSegment trailer={shown.trailer} labels={labels} readOnly disabled={props.disabled} testId={props.testId} />;
  }
  return (
    <PlateTail
      trailer={core.draft.trailer}
      labels={labels}
      suffix={model.suffix}
      suffixOpen={core.suffix.open}
      suffixPanelId={core.suffix.panelId}
      onSuffix={tail.toggleSuffix}
      canAddTrailer={model.canAddTrailer}
      onAddTrailer={tail.addTrailer}
      trailerProvinceOpen={core.province.open && core.target === "trailer"}
      provincePanelId={core.province.panelId}
      onTrailerProvince={(keyboard) => provinces.toggle("trailer", keyboard)}
      onText={tail.trailerText}
      onToggleKind={tail.toggleKind}
      onRemove={tail.removeTrailer}
      inputRef={refs.trailer}
      onTrailerBlur={(event) => {
        if (!refs.root.current?.contains(event.relatedTarget as Node | null)) props.onBlur?.(event);
      }}
      testId={props.testId}
    />
  );
}

function PlateInputInner(props: PlateInputProps) {
  const { placeholder, disabled, readOnly, testId, className = "w-full" } = props;
  const model = usePlateInput(props);
  const { labels, wired, refs, core, provinces, tail, handlers, shown, fit } = model;
  const { candidates, province, suffix } = core;
  const listId = useId();
  return (
    <>
      <Input
        {...wired}
        ref={refs.setInput}
        {...comboboxAttrs(listId, candidates.open, candidates.active)}
        autoComplete={inputAutoComplete(props.autoComplete, undefined)}
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        prefix={
          <PlateProvinceButton
            province={shown.province}
            labels={labels}
            disabled={disabled}
            readOnly={readOnly}
            open={province.open && core.target === "tractor"}
            panelId={province.panelId}
            onToggle={(keyboard) => provinces.toggle("tractor", keyboard)}
            part="plate-province"
            testId={partId(testId, "province")}
          />
        }
        suffix={tailOf(props, model)}
        className={className}
        {...fit.input}
        {...handlers}
      />
      {fit.placeholder ? <span ref={fit.placeholderRef} aria-hidden="true" style={fit.placeholder} data-part="plate-input-placeholder" /> : null}
      <ProvincePanel
        open={province.open && core.editable}
        anchorRef={refs.root}
        id={province.panelId}
        current={provinces.current}
        frequent={props.frequentProvinces}
        labels={labels}
        focusOnOpen={province.focusOnOpen}
        onPick={provinces.pick}
        onClose={provinces.close}
        testId={testId}
      />
      <SuffixPanel
        open={suffix.open && core.editable}
        anchorRef={refs.root}
        id={suffix.panelId}
        current={model.suffix}
        labels={labels}
        focusOnOpen={suffix.focusOnOpen}
        onPick={tail.pickSuffix}
        onClose={tail.closeSuffix}
        testId={testId}
      />
      <CandidateList open={candidates.open} anchorRef={refs.root} id={listId} items={core.items} active={candidates.active} query={core.filtering ? plateText(core.draft.rest) : ""} label={labels.candidates} onPick={core.pickCandidate} onDismiss={candidates.hide} testId={testId} />
    </>
  );
}

/** 车牌输入(省份格 + 同一输入框;编辑态尾字格与挂车一段);不带栅格缺省跨度,表单里用 `FieldPlate`。 */
export function PlateInput(props: PlateInputProps) {
  return (
    <OwnControlSize size={props.size}>
      <PlateInputInner {...props} />
    </OwnControlSize>
  );
}

/** 表单适配件:`FormField` / `Field` 里用,栅格缺省 1 列(与普通输入同宽)。宿主一律用它输入车牌。 */
export const FieldPlate = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldPlate(props: PlateInputProps) {
  return <PlateInput {...props} />;
}, 1);
