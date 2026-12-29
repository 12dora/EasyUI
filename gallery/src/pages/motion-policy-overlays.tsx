import { Button, Card, Dialog, PopoverSurface, toast } from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * 浮层跟随动效档位:对话框 / 弹层挂在 body 或原位,提示走全局 Toaster(在档位开关之外,
 * 靠 <html data-easy-motion> 镜像拿到档位)。关闭档:不播放入场 / 退场,关闭即卸载;轻量档:时长 ×0.6。
 */
export function OverlayMotionDemo() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  return (
    <Demo title="浮层" description="对话框、弹层、提示跟随档位;关闭档关闭即卸载,轻量档时长缩短。">
      <div className="flex flex-wrap items-start gap-2">
        <Button size="xs" variant="ghost" testId="motion-dialog-open" onClick={() => setDialogOpen(true)}>
          对话框
        </Button>
        <div className="relative">
          <Button size="xs" variant="ghost" testId="motion-popover-toggle" onClick={() => setPopoverOpen((open) => !open)}>
            弹层
          </Button>
          {popoverOpen ? (
            <PopoverSurface data-test-id="motion-popover" className="absolute left-0 top-full z-10 mt-1 w-48">
              <Card>
                <p className="text-body text-ink">筛选条件已保存</p>
              </Card>
            </PopoverSurface>
          ) : null}
        </div>
        <Button size="xs" variant="ghost" testId="motion-toast" onClick={() => toast.success("已保存", { duration: 1500 })}>
          提示
        </Button>
      </div>
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="合同详情" labels={{ close: "关闭" }} testId="motion-dialog">
        <p className="text-body text-ink-soft">客户:华东某制造企业 · 负责人:王小明</p>
      </Dialog>
    </Demo>
  );
}
