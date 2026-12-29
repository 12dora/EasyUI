import { Button, Switch } from "@easy-enterprise/ui";
import { AppShell } from "@easy-enterprise/ui/shell";
import { Modal, Select } from "antd";
import { useMemo, useState } from "react";

import { Demo } from "../demo";
import { SHELL_LABELS, buildNavModel, renderMemoryLink } from "./shell-parts";

/*
 * 宿主的常见嵌套:EasyAntdProvider(陈列站根)→ AppShell motionLevel="none"。外壳的 MotionPolicy 在 antd
 * Provider 之下,Provider 读不到它的 context,只能跟随 <html> 镜像;否则 CSS 已关动效、antd 仍在等
 * animationend,Modal 关不掉、下拉卡住。按需挂载:挂上后整页 <html> 档位变成 none,卸载即恢复。
 */
function NoneShell() {
  const [modalOpen, setModalOpen] = useState(false);
  const model = useMemo(() => buildNavModel("/workbench"), []);
  return (
    <div className="h-[24rem] min-w-0 overflow-hidden border border-hairline [&>div]:h-full" data-test-id="motion-antd-shell">
      <AppShell
        brand={<span className="text-body font-semibold text-ink">示例</span>}
        motionLevel="none"
        nav={{
          model,
          openPanelId: null,
          onOpenPanel: () => undefined,
          onBack: () => undefined,
          renderLink: renderMemoryLink,
          pathKey: "/workbench",
        }}
        labels={SHELL_LABELS}
      >
        <div className="flex flex-wrap items-start gap-3 p-4">
          <Button size="sm" testId="motion-antd-modal-open" onClick={() => setModalOpen(true)}>
            打开 antd 对话框
          </Button>
          <Select
            data-test-id="motion-antd-select"
            className="w-48"
            placeholder="选择区域"
            classNames={{ popup: { root: "motion-antd-select-popup" } }}
            options={[
              { value: "east", label: "华东" },
              { value: "north", label: "华北" },
            ]}
          />
        </div>
        <Modal
          open={modalOpen}
          title="确认归档"
          rootClassName="motion-antd-modal"
          destroyOnHidden
          onOk={() => setModalOpen(false)}
          onCancel={() => setModalOpen(false)}
        >
          归档后记录只读。
        </Modal>
      </AppShell>
    </div>
  );
}

export function AntdShellNoneDemo() {
  const [mounted, setMounted] = useState(false);
  return (
    <Demo title="antd 与外壳档位" description="EasyAntdProvider 之下的外壳设为关闭档:antd 对话框与下拉同样不播动效,关闭即消失。">
      <div className="flex flex-col gap-3">
        <Switch checked={mounted} onChange={setMounted} label="挂载外壳(动效关闭)" data-test-id="motion-antd-shell-toggle" />
        {mounted ? <NoneShell /> : null}
      </div>
    </Demo>
  );
}
