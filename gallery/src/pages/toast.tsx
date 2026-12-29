"use client";

import { Button, toast } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

// Toaster 由陈列站 App 挂载,本页只负责触发。
export default function ToastPage() {
  return (
    <div data-gallery-page="toast" className="flex flex-col gap-8">
      <Demo title="类型" description="左侧是库图标(成功 / 信息 / 警告 / 错误),不是字符标记;图标对白卡 ≥ 3:1,警告用深一档琥珀。success / info / warning 3 秒消失;error 15 秒,悬停暂停。">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              toast.success("已保存", { duration: 0 });
              toast.info("数据截至 10:30", { duration: 0 });
              toast.warning("请填写客户名称", { duration: 0 });
            }}
          >
            三种并排(常驻)
          </Button>
          <Button onClick={() => toast.success("已保存")}>success</Button>
          <Button onClick={() => toast.info("数据截至 10:30")}>info</Button>
          <Button onClick={() => toast.warning("请填写客户名称")}>warning</Button>
          <Button onClick={() => toast.error("保存失败:网络连接中断")}>error</Button>
        </div>
      </Demo>
      <Demo title="行为">
        <StateGrid columns={3}>
          <Variant label="常驻(duration: 0)">
            <Button onClick={() => toast.error("同步失败,请联系管理员", { duration: 0 })}>常驻错误</Button>
          </Variant>
          <Variant label="同 id 替换">
            <Button onClick={() => toast.info(`同步进度 ${Math.round(Math.random() * 100)}%`, { id: "gallery-sync" })}>
              更新进度
            </Button>
          </Variant>
          <Variant label="排队(最多同时 3 条)">
            <Button
              onClick={() => {
                for (let index = 1; index <= 5; index += 1) toast.success(`已导入第 ${index} 批`);
              }}
            >
              连续 5 条
            </Button>
          </Variant>
          <Variant label="可撤销">
            <Button onClick={() => toast.undo("已删除 3 条记录", () => toast.info("已恢复"), { label: "撤销" })}>
              删除 3 条
            </Button>
          </Variant>
          <Variant label="长文本">
            <Button
              onClick={() =>
                toast.warning("华东区域 2026 年第三季度客户回款明细中有 12 条记录缺少合同编号,已跳过导入。")
              }
            >
              长文本
            </Button>
          </Variant>
          <Variant label="清空">
            <Button variant="ghost" onClick={() => toast.clear()}>
              全部关闭
            </Button>
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
