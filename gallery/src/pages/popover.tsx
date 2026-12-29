"use client";

import { Button, Card, InfoTooltip, PopoverSurface, TruncatedText, useEscapeCapture } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { HoverCardDemo } from "./popover-hover-card";

function PopoverToggle() {
  const [open, setOpen] = useState(false);
  // 自绘浮层也登记进全库 Esc 层栈:放在对话框里时,Esc 先收它。
  useEscapeCapture(open, () => setOpen(false));
  return (
    <div className="relative inline-block">
      <Button aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        筛选
      </Button>
      {open ? (
        <PopoverSurface
          className="absolute left-0 top-full z-10 mt-2 w-56"
          data-test-id="gallery-popover"
        >
          <Card size="sm">
            <ul className="flex flex-col gap-1 text-body text-ink">
              <li>华东</li>
              <li>华南</li>
              <li>华北</li>
            </ul>
          </Card>
        </PopoverSurface>
      ) : null}
    </div>
  );
}

export default function PopoverPage() {
  return (
    <div data-gallery-page="popover" className="flex flex-col gap-8">
      <Demo title="PopoverSurface" description="调用方负责开合与定位;组件提供进出场动效与默认阴影。自绘浮层用 useEscapeCapture 接 Esc。">
        <div className="min-h-40">
          <PopoverToggle />
        </div>
      </Demo>
      <Demo title="TruncatedText" description="只有真被截断时才可聚焦,悬停或键盘聚焦显示全文;未截断时就是普通文本。">
        <StateGrid columns={3}>
          <Variant label="未截断">
            <div className="w-48 text-body text-ink">
              <TruncatedText>华东区</TruncatedText>
            </div>
          </Variant>
          <Variant label="单行截断">
            <div className="w-48 text-body text-ink">
              <TruncatedText>华东区重点客户与渠道运营部(上海、杭州、南京)</TruncatedText>
            </div>
          </Variant>
          <Variant label="两行截断(lines=2)">
            <div className="w-48 text-body text-ink">
              <TruncatedText lines={2}>额度按近 12 个月回款记录每月重算,超出额度的订单需经审批后方可发货。</TruncatedText>
            </div>
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="InfoTooltip" description="悬停、键盘聚焦或点按显示,Esc 关闭。">
        <StateGrid columns={3}>
          <Variant label="居中(默认)">
            <span className="text-body text-ink">
              回款率 <InfoTooltip label="回款率">已回款金额 ÷ 应收金额。</InfoTooltip>
            </span>
          </Variant>
          <Variant label="左对齐(align=start)">
            <span className="text-body text-ink">
              <InfoTooltip label="账期" align="start">
                自开票日起计算。
              </InfoTooltip>{" "}
              账期
            </span>
          </Variant>
          <Variant label="长文本">
            <span className="text-body text-ink">
              信用额度{" "}
              <InfoTooltip label="信用额度">
                额度按近 12 个月回款记录每月重算,超出额度的订单需经销售总监审批后方可发货。
              </InfoTooltip>
            </span>
          </Variant>
        </StateGrid>
      </Demo>
      <HoverCardDemo />
    </div>
  );
}
