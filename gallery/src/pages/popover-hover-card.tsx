"use client";

import { Button, HoverCard } from "@easy-enterprise/ui";
import { Button as AntButton } from "antd";

import { Demo, StateGrid, Variant } from "../demo";

const APPROVERS = ["张三(财务)", "李四(法务)", "王小明(总经理)"];

/** 表格单元格里的富列表:单元格只显示摘要,悬停 / 聚焦 / 点按看全部,浮层里的链接可点。 */
function ApproverCell() {
  return (
    <HoverCard
      interactive
      title="审批人"
      openDelay={300}
      testId="gallery-hover-card-list"
      content={
        <ul className="flex flex-col gap-1">
          {APPROVERS.map((name) => (
            <li key={name}>
              <a className="text-[rgb(var(--amber))] hover:underline" href="#approver">
                {name}
              </a>
            </li>
          ))}
        </ul>
      }
    >
      <span className="text-body text-ink underline decoration-dotted underline-offset-4">张三 等 3 人</span>
    </HoverCard>
  );
}

export function HoverCardDemo() {
  return (
    <Demo title="HoverCard" description="挂在任意触发元素上:悬停、键盘聚焦或触屏点按显示,移进浮层不关,Esc 关闭。可交互浮层按 ↓ 进入,Tab 照常去下一个元素。">
      <StateGrid columns={2}>
        <Variant label="表格单元格富列表(interactive)">
          <table className="w-full text-left text-body text-ink">
            <thead className="text-caption text-ink-faint">
              <tr>
                <th className="py-1 font-normal">单据</th>
                <th className="py-1 font-normal">审批人</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="py-1">报销单</td>
                <td className="py-1">
                  <ApproverCell />
                </td>
              </tr>
            </tbody>
          </table>
        </Variant>
        <Variant label="禁用按钮的原因(blockedReason)">
          {/* 库的 Button 用 blockedReason(仍可聚焦、点按出原因);antd / 原生禁用按钮才用 disabledReason 包一层。 */}
          <HoverCard content="没有导出权限,请联系管理员" testId="gallery-hover-card-disabled">
            <Button blockedReason="没有导出权限,请联系管理员">导出</Button>
          </HoverCard>
        </Variant>
        <Variant label="antd 禁用按钮的原因(disabledReason)">
          <HoverCard content="导出" disabledReason="没有导出权限,请联系管理员" testId="gallery-hover-card-antd-disabled">
            <AntButton disabled>导出</AntButton>
          </HoverCard>
        </Variant>
        <Variant label="文字链接">
          <span className="text-body text-ink">
            按{" "}
            <HoverCard content="已回款金额 ÷ 应收金额,按开票日统计。" placement="top" testId="gallery-hover-card-link">
              <a className="text-[rgb(var(--amber))] underline-offset-4 hover:underline" href="#rule">
                回款口径
              </a>
            </HoverCard>{" "}
            统计
          </span>
        </Variant>
      </StateGrid>
    </Demo>
  );
}
