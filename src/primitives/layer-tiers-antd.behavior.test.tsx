// @vitest-environment happy-dom
/**
 * 库的模态层与 antd Modal 同档(z 1000)时谁在上面。
 * 用户风险:页面上开过一次的「选择客户」antd Modal,之后从 SlideOver 表单里再开,压在侧滑下面 —— 看不见、点不到。
 * 前提(easy-ui/require-antd-modal-destroy):antd Modal / Drawer 写 destroyOnHidden,关闭即卸载 portal,重开时排到 body 末尾。
 */
import { Modal } from "antd";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { LAYER_Z_CLASS } from "./layer-tiers";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function Page() {
  const [picker, setPicker] = useState(false);
  const [sheet, setSheet] = useState(false);
  return (
    <MotionPolicy level="none">
      <button data-test-id="page-pick" onClick={() => setPicker(true)}>
        选择客户
      </button>
      <button data-test-id="open-sheet" onClick={() => setSheet(true)}>
        新建
      </button>
      <SlideOver open={sheet} onClose={() => setSheet(false)} title="新建" testId="sheet">
        <button data-test-id="sheet-pick" onClick={() => setPicker(true)}>
          选择客户
        </button>
      </SlideOver>
      <Modal open={picker} onCancel={() => setPicker(false)} title="选择客户" destroyOnHidden transitionName="" maskTransitionName="">
        列表
      </Modal>
    </MotionPolicy>
  );
}

function modalWrap(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".ant-modal-wrap");
}

describe("antd Modal 与 SlideOver 同档叠放", () => {
  it("页面上开关过一次的 antd Modal,从 SlideOver 里重开时排在侧滑之后(同 z 1000,后者在上)", async () => {
    view = await mount(<Page />);
    await click(byTestId(view.host, "page-pick"));
    await settle(30);
    expect(modalWrap()).not.toBeNull();
    await click(document.querySelector(".ant-modal-close")!);
    await settle(100);
    expect(modalWrap()).toBeNull();

    await click(byTestId(view.host, "open-sheet"));
    await settle(30);
    await click(byTestId(document.body, "sheet-pick"));
    await settle(30);
    const sheet = byTestId(document.body, "sheet");
    const wrap = modalWrap();
    expect(wrap).not.toBeNull();
    expect(sheet.className).toContain(LAYER_Z_CLASS.modal);
    // 同一 z 档、都在根层叠上下文里:文档顺序靠后者画在上面。
    expect(sheet.compareDocumentPosition(wrap!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
