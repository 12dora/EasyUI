"use client";

import { useState, type ReactNode } from "react";
import { StarRating } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* StarRating 陈列页:展示态半星 / 单星分值 / 评价数;输入态 radiogroup,悬停预览与分档文案;390 手机宽。 */

/** 390 宽手机舞台。 */
function PhoneStage({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div className="easy-workspace flex w-full max-w-[390px] flex-col gap-3 rounded-lg border border-hairline p-3" data-test-id={testId}>
      {children}
    </div>
  );
}

export default function StarRatingPage() {
  const [value, setValue] = useState(3);
  return (
    <div data-gallery-page="star-rating" className="flex flex-col gap-8">
      <Demo title="评分展示">
        <StateGrid columns={3}>
          <Variant label="中号半星">
            <StarRating value={4.5} />
          </Variant>
          <Variant label="小号整星">
            <StarRating value={3} size="sm" />
          </Variant>
          <Variant label="零分">
            <StarRating value={0} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="单星分值与评价数" description="紧凑展示单星分值，适合表格或卡片角落。">
        <StateGrid columns={3}>
          <Variant label="紧凑分值">
            <StarRating value={4.66} compact testId="star-rating-compact" />
          </Variant>
          <Variant label="紧凑含评价数">
            <StarRating value={4.2} compact count={128} size="sm" />
          </Variant>
          <Variant label="星级含评价数">
            <StarRating value={4.5} count={2360} testId="star-rating-count" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="评分输入" description="点击或方向键评分，悬停预览分档文案。">
        <StateGrid columns={3}>
          <Variant label={`可编辑（${value}分）`}>
            <StarRating value={value} onChange={setValue} aria-label="满意度" testId="star-rating-input" />
          </Variant>
          <Variant label="禁用">
            <StarRating value={2} onChange={() => {}} disabled aria-label="满意度" />
          </Variant>
          <Variant label="只读">
            <StarRating value={4} />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="手机宽度">
        <PhoneStage testId="star-rating-phone">
          <StarRating value={value} onChange={setValue} aria-label="满意度" />
          <StarRating value={4.66} compact count={128} size="sm" />
          <StarRating value={4.5} count={2360} size="sm" />
        </PhoneStage>
      </Demo>
    </div>
  );
}
