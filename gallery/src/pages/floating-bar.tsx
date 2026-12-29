import { Button, Checkbox, Icon } from "@easy-enterprise/ui";
import { FloatingBar } from "@easy-enterprise/ui/primitives/floating-bar";
import { useState } from "react";

import { Demo } from "../demo";

/*
 * FloatingBar 陈列页:顶边 / 底边可收起悬浮条(与 RecordNavigator 共用同一套右边缘停靠与滑动收起机制)。
 * 悬浮条经 Portal 挂到 body 下、不占文档流高度,默认收起不挂载(勾选后出现),供几何测试量宽屏单行与 390px 换行。
 */

function TopWarningDemo() {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Checkbox
        label="显示顶部警示悬浮条"
        checked={shown}
        onChange={(event) => setShown(event.target.checked)}
        testId="floating-bar-warning-toggle"
      />
      {shown ? (
        <FloatingBar
          edge="top"
          tone="warning"
          storageKey="gallery-warning"
          dockIcon={<Icon glyph="alertTriangle" />}
          dockLabel="展开身份模拟提示"
          testId="floating-bar-warning"
        >
          <span data-part="floating-bar-text">
            正在以「示例成员（sales-ops-demo-account@example-enterprise.invalid）」身份查看，操作仅用于核对，提交将被拒绝
          </span>
          <Button variant="outline" size="sm" onClick={() => setShown(false)} testId="floating-bar-warning-exit">
            退出模拟
          </Button>
        </FloatingBar>
      ) : null}
    </div>
  );
}

function BottomNeutralDemo() {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Checkbox
        label="显示底部中性悬浮条"
        checked={shown}
        onChange={(event) => setShown(event.target.checked)}
        testId="floating-bar-bottom-toggle"
      />
      {shown ? (
        <FloatingBar edge="bottom" tone="neutral" storageKey="gallery-bottom" testId="floating-bar-bottom">
          <span>已选中 3 条记录</span>
          <Button variant="outline" size="sm" onClick={() => setShown(false)} testId="floating-bar-bottom-clear">
            取消选择
          </Button>
        </FloatingBar>
      ) : null}
    </div>
  );
}

export default function FloatingBarPage() {
  return (
    <div data-gallery-page="floating-bar" className="flex flex-col gap-8">
      <Demo
        title="顶部警示悬浮条"
        description="固定在顶部且可停靠右边缘，不占用页面高度。"
        testId="floating-bar-warning-demo"
      >
        <TopWarningDemo />
      </Demo>
      <Demo
        title="底部中性悬浮条"
        description="固定在视口底部，自动避开吸底栏与页脚。"
        testId="floating-bar-bottom-demo"
      >
        <BottomNeutralDemo />
      </Demo>
    </div>
  );
}
