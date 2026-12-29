import { Button, SlideOver, SlideOverBodySkeleton, SlideOverHost, useSlideOverSelection } from "@easy-enterprise/ui";

import { Variant } from "../demo";

const CUSTOMERS = ["甲公司", "乙公司", "丙公司"] as const;

/*
 * 「打开哪一行」放在外部 selection 里:行点击只重渲染 SlideOverHost,持有 selection 的页面不重渲染。
 */
export function SlideOverSelectionDemo() {
  const selection = useSlideOverSelection<string>();
  return (
    <Variant label="外部 selection(useSlideOverSelection + SlideOverHost)">
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          {CUSTOMERS.map((name) => (
            <Button key={name} onClick={() => selection.show(name)}>
              {name}
            </Button>
          ))}
        </div>
        <SlideOverHost selection={selection}>
          {({ value, open }, close) => (
            <SlideOver open={open} onClose={close} size="sm" title={value ?? ""} deferBody testId="gallery-slide-over-selection">
              <p className="text-body text-ink-soft">{`${value ?? ""} · 跟进记录`}</p>
            </SlideOver>
          )}
        </SlideOverHost>
      </div>
    </Variant>
  );
}

/** 单独使用的加载占位:块(给 minHeight)与文字条。 */
export function SlideOverSkeletonDemo() {
  return (
    <>
      <Variant label="骨架块(minHeight)">
        <SlideOverBodySkeleton minHeight="6rem" testId="gallery-slide-over-skeleton-block" />
      </Variant>
      <Variant label="文字条(lines)">
        <SlideOverBodySkeleton lines={3} testId="gallery-slide-over-skeleton-lines" />
      </Variant>
    </>
  );
}
