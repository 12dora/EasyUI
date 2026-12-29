import { Badge, Button, Card, List, ListRow, type ListRowAction, type ListSize } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* List / ListRow 陈列页:尺寸、前导种类、右侧操作、below 附加行、exiting 退场。 */

const SIZES: ReadonlyArray<{ key: ListSize; label: string }> = [
  { key: "sm", label: "小号" },
  { key: "md", label: "中号" },
  { key: "lg", label: "大号" },
];

const TASKS = [
  { key: "t1", title: "差旅报销 · 王小明", meta: "提交于 09:12", amount: "¥ 2,340" },
  { key: "t2", title: "合同审批 · HT-2026-118", meta: "提交于 昨天", amount: "¥ 86,000" },
  { key: "t3", title: "采购申请 · 华东仓", meta: "提交于 10-14", amount: "¥ 12,800" },
] as const;

function SizeDemo() {
  return (
    <Demo title="尺寸">
      <StateGrid columns={3}>
        {SIZES.map(({ key, label }) => (
          <Variant key={key} label={label}>
            <Card flush>
              <List size={key} leading="icon" divided>
                {TASKS.map((task) => (
                  <ListRow key={task.key} leading={{ kind: "dot", tone: "warning" }} title={task.title} meta={task.meta} trailing={task.amount} />
                ))}
              </List>
            </Card>
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

function CheckboxList() {
  const [checked, setChecked] = useState<Record<string, boolean>>({ t1: true });
  return (
    <List leading="control" divided>
      {TASKS.map((task) => (
        <ListRow
          key={task.key}
          leading={{
            kind: "checkbox",
            checked: Boolean(checked[task.key]),
            onChange: (value) => setChecked((prev) => ({ ...prev, [task.key]: value })),
            label: task.title,
          }}
          title={task.title}
          meta={task.meta}
        />
      ))}
    </List>
  );
}

function LeadingDemo() {
  return (
    <Demo title="前导">
      <StateGrid columns={3}>
        <Variant label="复选框">
          <Card flush>
            <CheckboxList />
          </Card>
        </Variant>
        <Variant label="头像">
          <Card flush>
            <List leading="avatar" divided>
              <ListRow leading={{ kind: "avatar", name: "王小明" }} title="王小明" meta="销售部 · 华东" trailing={<Badge>在线</Badge>} />
              <ListRow leading={{ kind: "avatar", name: "张三" }} title="张三" meta="财务部" />
              <ListRow title="华东大区公用邮箱" meta="公共通知组" />
            </List>
          </Card>
        </Variant>
        <Variant label="可点击 / 超长文字">
          <Card flush>
            <List divided>
              <ListRow title="打开客户档案" meta="华东精密制造" onClick={() => undefined} trailingMeta="10:30" />
              <ListRow
                title="华东区域重点客户季度经营分析与回款风险跟踪汇总报告(第三季度)"
                meta="季度经营汇总 · 销售管理部"
                trailing="¥ 1,286,000"
              />
            </List>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const noop = () => undefined;

function TrailingActions() {
  return (
    <span className="inline-flex gap-1">
      <Button variant="link" size="xs" onClick={noop}>
        编辑
      </Button>
      <Button variant="link" size="xs" onClick={noop}>
        复制
      </Button>
      <Button variant="link" size="xs" onClick={noop}>
        删除
      </Button>
    </span>
  );
}

function FactList({ size, testId }: { size: ListSize; testId: string }) {
  return (
    <List size={size} divided testId={testId}>
      <ListRow title="客户来源" trailing="展会" />
      <ListRow title="跟进模板" trailing={<TrailingActions />} />
      <ListRow title="负责人" trailing="王小明" />
    </List>
  );
}

/** 右侧放 xs 链接按钮的行与纯文字行等高(巡检 list-row-height),两列并排时分隔线对齐。 */
function TrailingControlsDemo() {
  return (
    <Demo title="右侧操作" description="右侧放按钮或链接不改变行高，并排两列对齐。">
      <StateGrid columns={2}>
        <Variant label="小号 · 带操作">
          <Card flush>
            <FactList size="sm" testId="list-trailing-sm" />
          </Card>
        </Variant>
        <Variant label="小号 · 纯文字">
          <Card flush>
            <List size="sm" divided>
              <ListRow title="合同编号" trailing="HT-2026-118" />
              <ListRow title="附件" trailing="3 个" />
              <ListRow title="备注" trailing="—" />
            </List>
          </Card>
        </Variant>
        <Variant label="中号">
          <Card flush>
            <FactList size="md" testId="list-trailing-md" />
          </Card>
        </Variant>
        <Variant label="大号 · 头像">
          <Card flush>
            <List size="lg" leading="avatar" divided testId="list-trailing-lg">
              <ListRow leading={{ kind: "avatar", name: "王小明" }} title="王小明" trailing={<TrailingActions />} />
              <ListRow leading={{ kind: "avatar", name: "张三" }} title="张三" trailing="销售部" />
            </List>
          </Card>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const BELOW_ROWS = [
  { key: "so-0012", title: "发货单 SO-0012", meta: "待审核", action: "审核并制单" },
  { key: "so-0013", title: "发货单 SO-0013", meta: "待写入", action: "写入 ERP" },
  { key: "so-0014", title: "发货单 SO-0014", meta: "待审核", action: "审核并制单" },
];

/** below 放整行按钮:按钮下缘与下一行分隔线的间距 = 行内上下间距(三个尺寸各一列)。 */
function BelowButtonDemo() {
  return (
    <Demo title="附加行按钮">
      <div className="flex flex-col gap-3">
        {(["sm", "md", "lg"] as const).map((size) => (
          <Card key={size} flush>
            <List divided size={size}>
              {BELOW_ROWS.map((row) => (
                <ListRow
                  key={row.key}
                  title={row.title}
                  meta={row.meta}
                  below={
                    <Button size="xs" variant="link">
                      {row.action}
                    </Button>
                  }
                />
              ))}
            </List>
          </Card>
        ))}
      </div>
    </Demo>
  );
}

function ExitDemo() {
  const [rows, setRows] = useState<string[]>(TASKS.map((task) => task.key));
  const [exiting, setExiting] = useState<string | null>(null);
  const visible = TASKS.filter((task) => rows.includes(task.key));
  return (
    <Demo title="附加行与退场" description="操作后列表行平滑收起退场，再从列表移除。">
      <div className="flex flex-col gap-3">
        <Card flush>
          <List divided>
            {visible.map((task) => (
              <ListRow
                key={task.key}
                title={task.title}
                meta={task.meta}
                trailing={task.amount}
                exiting={exiting === task.key}
                onExited={() => {
                  setRows((prev) => prev.filter((key) => key !== task.key));
                  setExiting(null);
                }}
                below={
                  <div className="flex gap-2">
                    <Button size="xs" variant="link" onClick={() => setExiting(task.key)}>
                      同意
                    </Button>
                    <Button size="xs" variant="link" onClick={() => setExiting(task.key)}>
                      驳回
                    </Button>
                  </div>
                }
              />
            ))}
          </List>
        </Card>
        <div>
          <Button size="xs" variant="ghost" onClick={() => setRows(TASKS.map((task) => task.key))}>
            重置
          </Button>
        </div>
      </div>
    </Demo>
  );
}

const ROW_ACTIONS_MULTI: readonly ListRowAction[] = [
  { key: "out", label: "确认出库", onSelect: noop },
  { key: "link", label: "关联出库单", onSelect: noop },
  { key: "erp", label: "已在 ERP 处理", onSelect: noop },
  { key: "cancel", label: "作废", danger: true, onSelect: noop },
];

/** 行操作列:操作在行链接外最右独立一列,同列表共享最宽列宽,无操作行留等宽空位对齐 trailing。 */
function RowActionsDemo() {
  return (
    <Demo
      title="行操作列"
      description="操作位于最右独立列，超出两项或窄屏时收进更多。"
    >
      <Card flush>
        <List divided testId="list-row-actions-demo">
          <ListRow
            title="发货审批 · DN-2026-081"
            meta="示例机电有限公司 · 待出库"
            trailing="18.5 吨"
            href="#/list"
            actions={[{ key: "confirm", label: "确认出库", onSelect: noop }]}
          />
          <ListRow
            title="红字出库 · RO-2026-014"
            meta="示例化工集团 · 退货红冲"
            trailing="6.0 吨"
            href="#/list"
            actions={[
              { key: "red", label: "生成红字出库单并回写台账", onSelect: noop },
              { key: "rel", label: "关联出库单", onSelect: noop },
            ]}
          />
          <ListRow
            title="待出库领用 · SM-2026-032"
            meta="研发中心 · 样品领用申请"
            trailing="2.4 吨"
            actions={ROW_ACTIONS_MULTI}
          />
          <ListRow
            title="今日待办 · 报销审批"
            meta="王小明 · 差旅费报销单"
            trailing="1 张"
            actions={[{ key: "handle", label: "办理", onSelect: noop }]}
          />
          <ListRow
            title="已关联完成 · DN-2026-079"
            meta="示例贸易有限公司 · 已签收"
            trailing="10.0 吨"
            href="#/list"
          />
          <ListRow
            title="过磅审核 · WB-2026-009"
            meta="华东一号库 · 待复核过磅单"
            trailing="25.0 吨"
            below={<p className="m-0 text-caption text-ink-soft">车牌 沪A·00001 · 毛重 41.2 吨 · 皮重 16.2 吨</p>}
            actions={[
              { key: "audit", label: "审核", onSelect: noop },
              { key: "carpool", label: "调整拼车", onSelect: noop },
            ]}
          />
        </List>
      </Card>
    </Demo>
  );
}

export default function ListPage() {
  return (
    <div data-gallery-page="list" className="flex flex-col gap-8">
      <SizeDemo />
      <LeadingDemo />
      <RowActionsDemo />
      <TrailingControlsDemo />
      <BelowButtonDemo />
      <ExitDemo />
    </div>
  );
}
