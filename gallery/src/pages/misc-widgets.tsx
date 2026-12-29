"use client";

import { MiscDisplaySection } from "./misc-widgets-display";
import { MiscFloatSection } from "./misc-widgets-float";

/* 杂项小部件陈列页:各分区放在 misc-widgets-*.tsx,本文件只组装。 */
export default function MiscWidgetsPage() {
  return (
    <div data-gallery-page="misc-widgets" className="flex flex-col gap-8">
      <MiscDisplaySection />
      <MiscFloatSection />
    </div>
  );
}
