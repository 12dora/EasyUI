/** `PageLoadingSkeleton` 的共用零件与非列表变体的主体(详情 / 表单 / 左右分栏)。 */
export const shimmerClass = "animate-shimmer rounded-[calc(var(--radius-control)+1px)]";

export type PageLoadingVariant = "list" | "detail" | "form" | "split";

const CARD_CLASS = "paper-card overflow-hidden p-0";
const CARD_PAD_CLASS = "ui-stack px-4 py-4";
// 与 SplitPane mode="document" 的缺省(ws-lg 并排、侧栏 22rem、gap md)同一断点与列宽。
const SPLIT_CLASS = "grid grid-cols-1 items-start gap-[var(--ui-gap-sm,4px)] ws-lg:grid-cols-[minmax(0,1fr)_22rem]";

function range(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

export function SkeletonHeader() {
  return (
    <header className="border-b border-hairline pb-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className={`${shimmerClass} h-3 w-28`} />
          <div className={`${shimmerClass} h-7 w-full max-w-90`} />
          <div className={`${shimmerClass} h-4 w-full max-w-130`} />
        </div>
        <div className="flex items-center gap-2">
          <div className={`${shimmerClass} h-8 w-24`} />
          <div className={`${shimmerClass} h-8 w-20`} />
        </div>
      </div>
    </header>
  );
}

/** 一行「标签 + 值」。 */
function FieldRow({ stacked }: { stacked?: boolean }) {
  return (
    <div className={stacked ? "ui-stack-sm" : "grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4"} data-skeleton-field>
      <div className={`${shimmerClass} h-3 w-20`} />
      <div className={`${shimmerClass} h-8 w-full`} />
    </div>
  );
}

function SkeletonCard({ rows, stacked, testPart }: { rows: number; stacked?: boolean; testPart: string }) {
  return (
    <div className={CARD_CLASS} data-skeleton-card={testPart}>
      <div className="border-b border-hairline bg-paper-subtle px-4 py-3">
        <div className={`${shimmerClass} h-4 w-32`} />
      </div>
      <div className={CARD_PAD_CLASS}>
        {range(rows).map((row) => (
          <FieldRow key={row} stacked={stacked} />
        ))}
      </div>
    </div>
  );
}

/** 详情:页头 + 2–3 张描述列表卡。 */
export function DetailBody() {
  return (
    <div className="ui-stack-lg" data-skeleton-body="detail">
      {[4, 4, 3].map((rows, index) => (
        <SkeletonCard key={index} rows={rows} testPart="detail" />
      ))}
    </div>
  );
}

/** 表单:一张卡,宽屏两列的「标签 / 字段」行。 */
export function FormBody() {
  return (
    <div className={CARD_CLASS} data-skeleton-body="form">
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 px-4 py-4 ws-lg:grid-cols-2">
        {range(6).map((row) => (
          <FieldRow key={row} stacked />
        ))}
      </div>
    </div>
  );
}

/** 左右分栏:左表单卡、右窄汇总卡。 */
export function SplitBody() {
  return (
    <div className={SPLIT_CLASS} data-skeleton-body="split">
      <SkeletonCard rows={5} stacked testPart="main" />
      <SkeletonCard rows={3} testPart="side" />
    </div>
  );
}
