/**
 * FilterBar collapsible 行为测试共用夹具:量宽、字段格、根上各 part。
 * 只给测试用,不进任何导出入口。
 */
import { byTestId } from "../enterprise/behavior-test-utils";

export const FILTER_COLLAPSE_FIELDS = ["keyword", "status", "owner", "region", "created", "amount"];

/** 量宽容器当前宽度;测试里改这个数来切列数断点。 */
export const filterCollapseWidth = { current: 1200 };

/** 直接返回数组(作为 FilterBar 的直接子节点,每项一格)。 */
export function filterCollapseFields() {
  return FILTER_COLLAPSE_FIELDS.map((name) => <input key={name} aria-label={name} data-test-id={`f-${name}`} />);
}

export function filterCollapseParts(host: HTMLElement) {
  const root = byTestId(host, "fb");
  return {
    collapse: root.querySelector<HTMLElement>("[data-part='filter-collapse']"),
    shown: Array.from(root.querySelectorAll<HTMLElement>("[data-part='filter-grid'] [data-part='filter-cell']")).map((cell) => cell.dataset.filterKey),
    more: host.querySelector<HTMLElement>("[data-test-id='fb-more']"),
    toggle: host.querySelector<HTMLElement>("[data-test-id='fb-toggle']"),
  };
}

export function Named(_props: { name?: unknown }) {
  return null;
}

/** 只给可折叠网格的量宽容器一个宽度;其它元素保持 happy-dom 的 0。 */
export function installFilterCollapseMeasure(): () => void {
  const realClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.part === "filter-collapse" ? filterCollapseWidth.current : 0;
    },
  });
  return () => {
    if (realClientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", realClientWidth);
  };
}
