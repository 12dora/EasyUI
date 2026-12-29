import { Stepper, type StepItem } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/* Stepper 陈列页:横向(含窄面板六步)/ 纵向、出错态。事件流请用 Timeline。 */

const STEPS: StepItem[] = [
  { key: "info", title: "基本信息" },
  { key: "items", title: "明细", description: "至少一行" },
  { key: "files", title: "附件" },
  { key: "submit", title: "提交" },
];

/* 六步、标题长短不一:连接线等长,标题单行省略。 */
const SHIPMENT: StepItem[] = [
  { key: "request", title: "发货申请", description: "10-12" },
  { key: "dispatch", title: "ERP 发货单", description: "10-13" },
  { key: "audit", title: "发货单审核", description: "内勤" },
  { key: "sign", title: "签收" },
  { key: "invoice", title: "开票" },
  { key: "receipt", title: "回款" },
];

/* 紧凑步骤条:动作式标签(详情滑窗里的发货流程线)。 */
const SHIPMENT_ACTIONS: StepItem[] = [
  { key: "request", title: "发起发货申请" },
  { key: "dispatch", title: "录入 ERP 发货单" },
  { key: "audit", title: "审核 ERP 发货单" },
  { key: "sign", title: "录入回签" },
  { key: "invoice", title: "开具发票" },
  { key: "receipt", title: "核销回款" },
];

const WITH_ERROR: StepItem[] = [
  { key: "a", title: "导入文件", state: "done" },
  { key: "b", title: "校验数据", description: "3 行金额格式错误", state: "error" },
  { key: "c", title: "确认导入", state: "upcoming" },
];

export default function StepperPage() {
  return (
    <div data-gallery-page="stepper" className="flex flex-col gap-8">
      <Demo title="横向" description="current 之前为已完成,之后为未开始。">
        <Stepper steps={STEPS} current={1} testId="stepper-horizontal" />
      </Demo>
      <Demo title="窄面板里的六步" description="每步等宽,连接线等长;标题与说明各一行,超出省略(悬停看全文)。">
        <div className="flex flex-col gap-6">
          <div className="max-w-[28rem]">
            <Stepper steps={SHIPMENT} current={2} testId="stepper-narrow" />
          </div>
          <div className="max-w-[40rem]">
            <Stepper steps={SHIPMENT} current={4} />
          </div>
        </div>
      </Demo>
      <Demo title="紧凑 size=sm" description="20px 标记、13px 常规字重标题(当前步加粗)、12px 说明;连接线仍接在标记中心。横向纵向同一套字号。">
        <div className="flex flex-col gap-6">
          <div className="max-w-[44rem]">
            <Stepper steps={SHIPMENT_ACTIONS} current={2} size="sm" testId="stepper-sm" />
          </div>
          <StateGrid columns={2}>
            <Variant label="sm 纵向">
              <Stepper steps={SHIPMENT_ACTIONS.slice(0, 4)} current={1} size="sm" orientation="vertical" />
            </Variant>
            <Variant label="sm 出错">
              <Stepper steps={WITH_ERROR} size="sm" />
            </Variant>
          </StateGrid>
        </div>
      </Demo>
      <Demo title="纵向与出错">
        <StateGrid columns={2}>
          <Variant label="纵向">
            <Stepper steps={STEPS} current={2} orientation="vertical" />
          </Variant>
          <Variant label="出错">
            <Stepper steps={WITH_ERROR} orientation="vertical" testId="stepper-error" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
