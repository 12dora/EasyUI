// @vitest-environment happy-dom
/**
 * 用户风险:凭据输入框的回调改名后没接上,输入的新密钥丢失,或「清除」勾选没有传出,
 * 保存时仍保留旧凭据(或误清空)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, mount, type MountedView } from "./behavior-test-utils";
import { EnterpriseSecretField } from "./shared-settings";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function mountField(props: { value?: string; clear?: boolean; disabled?: boolean }) {
  const onChange = vi.fn();
  const onClearChange = vi.fn();
  return mount(
    <EnterpriseSecretField
      id="secret"
      label="密钥"
      clearLabel="清除已保存的密钥"
      value={props.value ?? ""}
      clear={props.clear ?? false}
      disabled={props.disabled}
      onChange={onChange}
      onClearChange={onClearChange}
      testId="secret-field"
    />,
  ).then((mounted) => {
    view = mounted;
    return { host: mounted.host, onChange, onClearChange };
  });
}

describe("EnterpriseSecretField", () => {
  it("输入回传 onChange(新值),勾选清除回传 onClearChange(布尔)", async () => {
    const { host, onChange, onClearChange } = await mountField({});
    await fill(host.querySelector<HTMLInputElement>("input#secret")!, "s3cret");
    expect(onChange).toHaveBeenCalledWith("s3cret");
    await click(byTestId(host, "secret-field-clear"));
    expect(onClearChange).toHaveBeenCalledWith(true);
  });

  it("勾选清除后输入框禁用;disabled 时勾选框也禁用", async () => {
    const cleared = await mountField({ clear: true });
    expect(cleared.host.querySelector<HTMLInputElement>("input#secret")!.disabled).toBe(true);
    await view?.unmount();
    const disabled = await mountField({ disabled: true });
    expect((byTestId(disabled.host, "secret-field-clear") as HTMLInputElement).disabled).toBe(true);
  });
});
