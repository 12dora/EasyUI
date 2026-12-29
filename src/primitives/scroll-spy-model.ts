/**
 * 滚动跟随的判定规则(纯函数)。
 *
 * 一列分区(长设置页的几张卡 / 长详情页的分节 / 一整份逐项卡片)一次铺开,当前项由滚动位置决定:
 * 谁的顶边刚越过判定线,谁就是当前项。判定线放在哪由调用方量好传进来(`readSections` 的 `offset`):
 * 缺省是吸顶页眉下沿 + 16px(落点线),也可以压在可视带中段(`bandLineOf`)。
 * 这里只有规则;DOM 测量在 `scroll-spy-dom.ts`,到站判定在 `scroll-spy-settle.ts`,hook 在 `use-scroll-spy.ts`。
 */

/** 一个分区在滚动区里的位置。 */
export interface SpySection {
  id: string;
  /** 分区顶边相对判定线的偏移(px);负数表示已经滚过判定线。 */
  top: number;
  /** 是否与可见带相交(整块滚出视野的不参与判定)。 */
  visible: boolean;
}

/**
 * 判定线比基准线再低几像素:基准严格取 0 时,一次落点的亚像素误差就会把目标分区判成「还没到」,
 * 当前项因此退回上一项。
 */
export const ACTIVE_LINE_PX = 4;

export interface SpyInput {
  sections: readonly SpySection[];
  /** 当前项;没有任何分区可判定时原样留着。 */
  current: string | null;
  /** 程序化平滑滚动还在路上:这期间不跟随,否则一路掠过的分区会把当前项改来改去。 */
  suppressed: boolean;
  /** 滚动区已经到底:最后一个分区再也够不到判定线了。 */
  atEnd: boolean;
  /**
   * 这一帧要认领的跳转目标(点目录 / 进场落点)。不是一直生效的「磁吸」:
   * `activationRatio` 为 0 时只在到站那一帧传;大于 0 时传到用户自己滚动为止。
   */
  jumped?: string | null;
}

/**
 * 当前项:跨过判定线的分区里最靠下的那个(也就是正盖住判定线的那个);
 * 一个都没跨过(滚到最顶上)时取最靠上的那个。
 *
 * `atEnd` 是独立的出口:最后几个分区加起来不够一屏时,末个分区的顶边永远到不了判定线,
 * 按上面的规则会被上一项顶掉 —— 而屏幕上明明停在末尾。到底时一律取最靠下的那个可见分区。
 */
export function activeSectionId(sections: readonly SpySection[], current: string | null, atEnd = false): string | null {
  const visible = sections.filter((section) => section.visible);
  if (visible.length === 0) return current;
  if (atEnd) return bottommost(visible).id;
  const crossed = visible.filter((section) => section.top <= ACTIVE_LINE_PX);
  return (crossed.length > 0 ? bottommost(crossed) : topmost(visible)).id;
}

/**
 * 跟随一步:被抑制时当前项不动;要认领的跳转目标(仍看得见)一律算当前项,压过 `atEnd`。
 *
 * 认领不看距离:够不到判定线的落点(滚动区已经到底、刚点的那一项顶边停在线下一两百像素)
 * 常规规则会判成上一项,`atEnd` 会判成最靠下那个,两条都不是刚点的那项。
 */
export function nextActiveSectionId({ sections, current, suppressed, atEnd, jumped = null }: SpyInput): string | null {
  if (suppressed) return current;
  const target = jumped === null ? undefined : sections.find((section) => section.id === jumped);
  // 目标整块都滚出视野了就不认:那不是「刚落位」,是落点被后续布局挤跑了。
  if (target?.visible) return target.id;
  return activeSectionId(sections, current, atEnd);
}

function bottommost(sections: readonly SpySection[]): SpySection {
  return sections.reduce((best, section) => (section.top > best.top ? section : best));
}

function topmost(sections: readonly SpySection[]): SpySection {
  return sections.reduce((best, section) => (section.top < best.top ? section : best));
}
