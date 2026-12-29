"use client";

import { forwardRef, useId, type ButtonHTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { useStandardControlSize } from "../control-size";
import { RouterLink, type RouterLinkBehavior } from "../router";
import { pickLinkBehavior } from "../router/router";
import { toast } from "../toast";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "./button-classes";
import { SPINNER_BOX_CLASS, buttonLabelChildren } from "./button-label";

export {
  BUTTON_LABEL_CAP_CLASS,
  BUTTON_LABEL_CLASS,
  buttonClasses,
  type ButtonClassArgs,
  type ButtonSize,
  type ButtonVariant,
} from "./button-classes";

type Variant = ButtonVariant;

interface BaseProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: ButtonSize;
  /**
   * 动作进行中(提交、重试…):转圈、不可再点,`aria-busy` + `aria-disabled`。不用原生 `disabled`,
   * 按钮保留焦点(键盘 Enter 触发后焦点不掉到 `<body>`),点击 / Enter / 空格 / 表单隐式提交都在 click 里拦下。与 Form / Dialog / SlideOver 的 `busy` 同义;数据加载用各容器的 `loading`。
   * 不转圈但要保留焦点的按钮(进行中的「取消」)传 `aria-disabled`:同样不可点、不掉焦点。 */
  busy?: boolean;
  blockedReason?: string;
  /**
   * 阻断提示的 toast 级别。默认 `warning`(礼貌播报、3 秒自动消失), 表单必填/格式
   * 校验一律用默认值 —— 动作压根没执行, 持久的信号是按钮仍然处于阻断态, toast 只是
   * "为什么点不动" 的即时提示。
   *
   * `error` 是重语义: assertive 打断读屏 + 15 秒可暂停倒计时。只有真正的系统级失败
   * 才配得上, 不要拿来表达输入没填完。
   */
  blockedToastVariant?: "warning" | "error";
  onBlockedClick?: () => void;
  /** 测试定位 → `data-test-id`,按钮与链接两种模式的唯一入口(链接模式不读原生 `data-test-id`)。 */
  testId?: string;
  /**
   * 给了 `href` 就渲染为链接(经 `RouterLink`,走 `EasyRouterProvider` 注入的路由),外观与按钮一致。
   * 禁用 / 进行中 / 受阻时不导航,带 `aria-disabled`;进行中与受阻保留 href(仍可聚焦),点击被拦下。宿主自建链接可用 `buttonClasses()` 取同款样式。
   */
  href?: string;
  target?: string;
  rel?: string;
  /** 链接模式:替换当前历史记录而非新增。 */
  replace?: boolean;
  /** 链接模式:预取目标页;省略时按宿主路由缺省(原生 `<a>` 忽略)。 */
  prefetch?: boolean;
  /** 链接模式:跳转后是否滚到顶部;省略时按宿主路由缺省。 */
  scroll?: boolean;
}

/**
 * `iconOnly` — square button (width = height of the size, no padding) holding just an
 * icon; an `aria-label` is required so the action stays named for screen readers.
 */
/**
 * `inline` — 行内链接(只配 `variant="link"`,不配 `iconOnly`):表格 / 卡片里可点的名称。文字贴盒边(无内边距),
 * 与列头和次行文字天然对齐,不要再用负外边距去对齐;悬停只加下划线,焦点环内缩(放进单行省略的格子也不被裁)。高度同尺寸档,行高不变。
 */
type InlineProps = { inline?: false } | { inline: true; variant: "link"; iconOnly?: false };

type Props = BaseProps & ({ iconOnly?: false } | { iconOnly: true; "aria-label": string }) & InlineProps;

/** Button 的全部 props(含 iconOnly 判别联合),供包装组件透传。 */
export type ButtonProps = Props;


function announceBlocked(reason: string | undefined, level: "warning" | "error" = "warning", onBlockedClick?: () => void) {
  onBlockedClick?.();
  if (!reason) return;
  const show = level === "error" ? toast.error : toast.warning;
  show(reason);
}

function isControlSize(size: ButtonSize = "md"): boolean {
  return size === "md";
}


function Spinner() {
  return (
    <span
      data-part="spinner"
      aria-hidden="true"
      className={`${SPINNER_BOX_CLASS} animate-spin rounded-full border border-current border-r-transparent opacity-70`}
    />
  );
}

interface LinkModeArgs {
  href: string;
  behavior: RouterLinkBehavior;
  inert: boolean;
  className: string;
  testId?: string;
  /** 结构标记,缺省 `button`(包装组件经 `data-part` 覆盖,与按钮模式一致)。 */
  dataPart: string;
  /** 受阻(仍可聚焦、点击只提示原因)或调用方显式给的 `aria-disabled`,同按钮模式。 */
  ariaDisabled?: boolean;
  busy?: boolean;
  ref?: Ref<HTMLAnchorElement>;
  ariaLabel?: string;
  describedBy?: string;
  title?: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  onPointerEnter?: (event: PointerEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}

/** 链接模式:disabled 渲染无 href 的 `<a aria-disabled>`,彻底不导航;受阻 / 进行中保留 href,点击被拦下,aria 同按钮模式。 */
function renderLink(a: LinkModeArgs) {
  const busy = a.busy ? true : undefined;
  if (a.inert) {
    return (
      <a
        ref={a.ref}
        aria-disabled="true"
        aria-busy={busy}
        role="link"
        data-part={a.dataPart}
        data-test-id={a.testId}
        aria-label={a.ariaLabel}
        title={a.title}
        className={a.className}
        onPointerEnter={a.onPointerEnter}
      >
        {a.children}
      </a>
    );
  }
  return (
    <RouterLink
      {...pickLinkBehavior(a.behavior)}
      ref={a.ref}
      href={a.href}
      testId={a.testId}
      data-part={a.dataPart}
      aria-label={a.ariaLabel}
      aria-describedby={a.describedBy}
      aria-disabled={a.ariaDisabled || undefined}
      aria-busy={busy}
      title={a.title}
      className={a.className}
      onClick={a.onClick}
      onPointerEnter={a.onPointerEnter}
    >
      {a.children}
    </RouterLink>
  );
}

/** 链接模式的 `aria-disabled`:受阻,或调用方显式给了 true。 */
function linkAriaDisabled(blocked: boolean, ariaDisabled: ButtonHTMLAttributes<HTMLButtonElement>["aria-disabled"]): boolean {
  return blocked || isAriaDisabled(ariaDisabled);
}

/** 调用方显式给的 `aria-disabled`(不可用但保留焦点):与 busy / 受阻同一条点击拦截。 */
function isAriaDisabled(value: ButtonHTMLAttributes<HTMLButtonElement>["aria-disabled"]): boolean {
  return value === true || value === "true";
}

/** `held`:点击被拦(进行中 / 显式 aria-disabled);`dim`:套受阻外观(显式 aria-disabled 不转圈,靠它显出不可用)。 */
function holdState(blocked: boolean, busy: boolean | undefined, ariaDisabled: ButtonHTMLAttributes<HTMLButtonElement>["aria-disabled"]) {
  const soft = !blocked && !busy && isAriaDisabled(ariaDisabled);
  return { held: Boolean(busy) || soft, dim: blocked || soft };
}

function isInert(disabled?: boolean, busy?: boolean): boolean {
  return Boolean(disabled || busy);
}

function isBlocked(reason: string | undefined, disabled?: boolean, busy?: boolean): boolean {
  return Boolean(reason) && !isInert(disabled, busy);
}

interface StateAttrArgs {
  size: ButtonSize;
  iconOnly?: boolean;
  blocked: boolean;
  busy?: boolean;
  ariaDisabled: ButtonHTMLAttributes<HTMLButtonElement>["aria-disabled"];
}

/** 按钮状态相关的 data-* / aria-* 属性。 */
function stateAttrs({ size, iconOnly, blocked, busy, ariaDisabled }: StateAttrArgs) {
  return {
    "data-control": isControlSize(size) ? "true" : undefined,
    "data-icon-only": iconOnly ? "true" : undefined,
    "aria-disabled": blocked || busy ? true : ariaDisabled,
    "aria-busy": busy ? true : undefined,
    // xs 是行内动作档(与 sm 同高、更窄):对齐巡检据此不把它当成同排控件比较高度。只在 xs 时写,不盖宿主透传的 data-size。
    ...(size === "xs" ? { "data-size": "xs" } : {}),
  };
}

/** 包装组件经 `data-part` 覆盖的结构标记(按钮模式由 `{...rest}` 覆盖,链接模式在这里取)。 */
function dataPartOf(rest: object): string {
  const value = (rest as Record<string, unknown>)["data-part"];
  return typeof value === "string" ? value : "button";
}


/**
 * 只有文字真被省略时才给全文 `title`(悬停时现量,不挂观察器);没省略就去掉,宿主自己的 `title` 不经这里。
 * 读屏不受影响:省略只是视觉,可访问名称始终是全文。
 */
function syncOverflowTitle(element: HTMLElement): void {
  const labels = Array.from(element.querySelectorAll<HTMLElement>("[data-part='button-label']"));
  const truncated = labels.some((label) => label.scrollWidth > label.clientWidth + 1);
  if (truncated) element.setAttribute("title", (element.textContent ?? "").trim());
  else element.removeAttribute("title");
}

type PointerEnterHandler<E extends HTMLElement> = ((event: PointerEvent<E>) => void) | undefined;

function overflowTitleHandler<E extends HTMLElement>(hostTitle: string | undefined, own: PointerEnterHandler<E>): PointerEnterHandler<E> {
  if (hostTitle !== undefined) return own;
  return (event) => {
    syncOverflowTitle(event.currentTarget);
    own?.(event);
  };
}

/**
 * `ref` 指向实际渲染的节点:按钮模式是 `<button>`,给了 `href` 时是 `<a>`(元素类型随 `href` 变,用 `href` 的调用点自行断言)。
 */
/**
 * 受阻原因不只在点击时 toast:悬停给 `title`(宿主自己的 `title` 优先),读屏经 `aria-describedby` 读到(与「⋯」菜单项的 `title` 同一原因)。
 * 原因文本做按钮的兄弟节点(不进按钮的 textContent / 可访问名称,宿主按按钮文字找按钮的断言不受影响);视觉隐藏、不占版面。
 */
function useBlockedReason(
  blocked: boolean,
  blockedReason: string | undefined,
  hostTitle: string | undefined,
  hostDescribedBy: string | undefined,
) {
  const reasonId = useId();
  const reason = blocked ? blockedReason : undefined;
  if (!reason) return { title: hostTitle, describedBy: hostDescribedBy, node: null };
  return {
    title: hostTitle ?? reason,
    describedBy: [hostDescribedBy, reasonId].filter(Boolean).join(" "),
    node: (
      <span id={reasonId} className="easy-visually-hidden" aria-hidden="true" data-part="button-blocked-reason">
        {reason}
      </span>
    ),
  };
}

/** 有受阻原因时把原因节点放在控件之后(兄弟节点)。 */
function withReason(control: ReactNode, reasonNode: ReactNode) {
  return reasonNode ? (
    <>
      {control}
      {reasonNode}
    </>
  ) : (
    control
  );
}

export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, Props>(function Button(
  {
    variant,
    size: sizeProp,
    iconOnly,
    inline,
    busy,
    blockedReason,
    blockedToastVariant,
    onBlockedClick,
    className,
    children,
    disabled,
    "aria-disabled": ariaDisabled,
    testId,
    href,
    target,
    rel,
    replace,
    prefetch,
    scroll,
    title: hostTitle,
    type = "button",
    ...rest
  },
  ref,
) {
  // 未显式给 size 时跟随 ControlSizeProvider(sm/md/lg 一一对应;半高 2xs 区域里按 sm)。
  const contextSize = useStandardControlSize();
  const size: ButtonSize = sizeProp ?? contextSize;
  const blocked = isBlocked(blockedReason, disabled, busy);
  const { held, dim } = holdState(blocked, busy, ariaDisabled);
  // `href` 只换元素(`<a>`),不换外观:缺省变体与按钮模式相同(图标按钮 ghost,其余 outline);要文字链接显式 `variant="link"`。
  const classes = buttonClasses({ variant, size, iconOnly, inline, blocked: dim, className });
  const reason = useBlockedReason(blocked, blockedReason, hostTitle, rest["aria-describedby"]);
  const titleProp = reason.title;
  const describedBy = reason.describedBy;
  const content = (
    <>
      {busy && <Spinner />}
      {iconOnly ? children : buttonLabelChildren(children)}
    </>
  );
  const reasonNode = reason.node;
  function handleClick(event: MouseEvent<HTMLButtonElement | HTMLAnchorElement>) {
    // 进行中 / 显式 aria-disabled 与受阻同一条拦截:可聚焦、不执行(含 submit 的默认行为);只有受阻才提示原因。
    if (!blocked && !held) {
      (rest.onClick as ((e: typeof event) => void) | undefined)?.(event);
      return;
    }
    event.preventDefault();
    if (held) return;
    announceBlocked(blockedReason, blockedToastVariant, onBlockedClick);
  }

  if (href !== undefined) {
    const link = renderLink({
      ref: ref as Ref<HTMLAnchorElement>,
      href,
      behavior: { target, rel, replace, prefetch, scroll },
      // 进行中仍保留 href(可聚焦、焦点不掉),点击由 handleClick 拦下;只有 disabled 才渲染无 href 的 `<a>`。
      inert: Boolean(disabled),
      className: classes,
      testId,
      dataPart: dataPartOf(rest),
      ariaDisabled: linkAriaDisabled(blocked || Boolean(busy), ariaDisabled),
      busy,
      ariaLabel: rest["aria-label"],
      describedBy,
      title: titleProp,
      onClick: handleClick,
      onPointerEnter: overflowTitleHandler<HTMLAnchorElement>(titleProp, undefined),
      children: content,
    });
    return withReason(link, reasonNode);
  }

  const button = (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      type={type}
      disabled={disabled}
      data-part="button"
      {...rest}
      {...(testId === undefined ? {} : { "data-test-id": testId })}
      {...stateAttrs({ size, iconOnly, blocked, busy, ariaDisabled })}
      aria-describedby={describedBy}
      title={titleProp}
      onPointerEnter={overflowTitleHandler(titleProp, rest.onPointerEnter)}
      onClick={handleClick}
      className={classes}
    >
      {content}
    </button>
  );
  return withReason(button, reasonNode);
});
