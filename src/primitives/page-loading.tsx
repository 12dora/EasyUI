import { DetailBody, FormBody, SkeletonHeader, SplitBody, shimmerClass, type PageLoadingVariant } from "./page-loading-parts";

export type { PageLoadingVariant };

interface PageLoadingSkeletonProps {
  readonly rowCount?: number;
  /** 骨架形态:`list`(缺省,筛选条 + 表格)/ `detail`(描述列表卡)/ `form`(一张表单卡)/ `split`(左表单右汇总,同 SplitPane document 的断点)。`rowCount` 只对 `list` 生效。 */
  readonly variant?: PageLoadingVariant;
  readonly testId?: string;
}

const BODIES = { detail: DetailBody, form: FormBody, split: SplitBody } as const;

export function PageLoadingSkeleton({ rowCount = 6, variant = "list", testId }: PageLoadingSkeletonProps) {
  if (variant !== "list") return <VariantSkeleton variant={variant} testId={testId} />;
  const rows = Array.from({ length: rowCount }, (_, index) => index);

  return (
    <section
      aria-busy="true"
      aria-live="polite"
      className="ui-stack-lg"
      data-test-id={testId}
    >
      <SkeletonHeader />

      <div className="flex flex-wrap items-end gap-3">
        <div className={`${shimmerClass} h-10 min-w-55 max-w-md flex-1`} />
        <div className={`${shimmerClass} h-8 w-28`} />
        <div className={`${shimmerClass} h-8 w-24`} />
      </div>

      <div className="paper-card overflow-hidden p-0">
        <div className="border-b border-hairline bg-paper-subtle px-3 py-3">
          <div className="grid grid-cols-[1.15fr_0.8fr_0.8fr_0.7fr_0.6fr] gap-4">
            <div className={`${shimmerClass} h-3`} />
            <div className={`${shimmerClass} h-3`} />
            <div className={`${shimmerClass} h-3`} />
            <div className={`${shimmerClass} h-3`} />
            <div className={`${shimmerClass} h-3`} />
          </div>
        </div>
        <div>
          {rows.map((row) => (
            <div
              key={row}
              className="grid grid-cols-[1.15fr_0.8fr_0.8fr_0.7fr_0.6fr] gap-4 border-b border-hairline-soft px-3 py-3 last:border-b-0"
              data-skeleton-row
            >
              <div className={`${shimmerClass} h-4`} />
              <div className={`${shimmerClass} h-4`} />
              <div className={`${shimmerClass} h-4`} />
              <div className={`${shimmerClass} h-4`} />
              <div className={`${shimmerClass} h-4`} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function VariantSkeleton({ variant, testId }: { variant: Exclude<PageLoadingVariant, "list">; testId?: string }) {
  const Body = BODIES[variant];
  return (
    <section aria-busy="true" aria-live="polite" className="ui-stack-lg" data-variant={variant} data-test-id={testId}>
      <SkeletonHeader />
      <Body />
    </section>
  );
}
