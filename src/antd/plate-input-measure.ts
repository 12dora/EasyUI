/**
 * `PlateInput` 的排版实测(只读 DOM,不含车牌规则):输入框内容盒宽、按输入框计算字体量文字宽、控件盒、视口横向范围。
 * 单独成模块,行为测试替换它来模拟窄格子(happy-dom 没有排版)。
 */

function px(value: string): number {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : 0;
}

/** 输入框内容盒宽(去掉左右内边距;不含边框)。 */
export function inputContentWidth(input: HTMLInputElement): number {
  const style = getComputedStyle(input);
  return input.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
}

/**
 * 控件盒里输入框内容盒以外占的宽:根的边框 + 内边距 + 间距、其余子节点(省份格、编辑态尾部)连外边距、输入框自己的内边距与边框。
 * 子节点按自身宽量(antd 前后缀不伸缩),输入框被挤窄时也量得准。
 */
export function affixChrome(root: HTMLElement, input: HTMLInputElement): number {
  const own = getComputedStyle(root);
  const children = [...root.children] as HTMLElement[];
  let width = px(own.borderLeftWidth) + px(own.borderRightWidth) + px(own.paddingLeft) + px(own.paddingRight) + px(own.columnGap) * Math.max(0, children.length - 1);
  for (const child of children) {
    const style = getComputedStyle(child);
    const box = child === input ? px(style.paddingLeft) + px(style.paddingRight) + px(style.borderLeftWidth) + px(style.borderRightWidth) : child.getBoundingClientRect().width;
    width += box + px(style.marginLeft) + px(style.marginRight);
  }
  return width;
}

/** 按输入框的计算字体量一段文字的宽(不可见的测量节点,量完即删)。 */
export function inputTextWidth(input: HTMLInputElement, text: string): number {
  if (!text) return 0;
  const style = getComputedStyle(input);
  const probe = document.createElement("span");
  probe.textContent = text;
  probe.style.cssText = "position:absolute;left:-10000px;top:0;visibility:hidden;white-space:pre;";
  probe.style.fontFamily = style.fontFamily;
  probe.style.fontSize = style.fontSize;
  probe.style.fontWeight = style.fontWeight;
  probe.style.fontStyle = style.fontStyle;
  probe.style.letterSpacing = style.letterSpacing;
  probe.style.textTransform = style.textTransform;
  probe.style.fontFeatureSettings = style.fontFeatureSettings;
  document.body.appendChild(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}

/** 盒(视口坐标)+ 占位要照抄的排版(`display` / `vertical-align`)。 */
export interface PlateBox {
  left: number;
  top: number;
  width: number;
  height: number;
  display: string;
  verticalAlign: string;
}

/** 量一个节点的盒。 */
export function boxOf(node: HTMLElement): PlateBox {
  const rect = node.getBoundingClientRect();
  const style = getComputedStyle(node);
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height, display: style.display, verticalAlign: style.verticalAlign };
}

/** 视口的横向范围(不含竖向滚动条)。 */
export function viewportSpan(): { left: number; right: number } {
  return { left: 0, right: document.documentElement.clientWidth || window.innerWidth };
}
