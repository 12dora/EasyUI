// @vitest-environment happy-dom
/**
 * 用户风险:在表单或筛选栏的输入框里打字,浏览器弹出别的页面 / 站点填过的历史值,挡住真正的候选;
 * 反过来,登录 / 改密码框被库关掉填充,浏览器的密码管理失效。
 */
import { ConfigProvider, Select, type FormInstance, type GetRef } from "antd";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { useOwnedInputAutoComplete } from "./autocomplete-default";

import { EntityPicker } from "./antd/entity-picker";
import { FieldAutoComplete } from "./antd/field-adapter-autocomplete";
import { FieldCascader } from "./antd/field-adapter-cascader";
import { FieldDatePicker } from "./antd/field-adapter-date";
import { FieldInput, FieldTextArea } from "./antd/field-adapter-input";
import { FieldMentions } from "./antd/field-adapter-mentions";
import { FieldInputNumber } from "./antd/field-adapter-number";
import { FieldSelect } from "./antd/field-adapter-select";
import { FieldTransfer } from "./antd/field-adapter-transfer";
import { FieldTagInput } from "./antd/field-adapters-more-tag";
import { Form as AntdForm } from "./antd/form-store";
import { PlateInput } from "./antd/plate-input";
import { RegionCascader } from "./antd/region-cascader";
import { TreePicker } from "./antd/tree-picker";
import { EnterpriseCredentialLoginSurface } from "./enterprise/auth-surfaces";
import { mount, type MountedView } from "./enterprise/behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./enterprise/label-catalog";
import { PdfFindBar } from "./pdf/pdf-find-bar";
import { PDF_PREVIEW_LABEL_CATALOG } from "./pdf/pdf-preview-labels";
import { Input, Textarea } from "./primitives/field";
import { Form } from "./primitives/form";
import { SearchInput } from "./primitives/search-input";
import { QueryInput } from "./search/query-input";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 带 testId 的元素本身是输入框就读它;复合控件挂在外层容器上,读里面的文本输入框。 */
function autocompleteOf(testId: string): string | null {
  const element = document.querySelector(`[data-test-id="${testId}"]`);
  const control = element?.matches("input, textarea")
    ? element
    : element?.querySelector("input:not([type='checkbox']):not([type='radio']), textarea");
  return control?.getAttribute("autocomplete") ?? null;
}
const formAutocomplete = () => document.querySelector("form")?.getAttribute("autocomplete") ?? null;

describe("表单层:库渲染的 <form> 缺省 autocomplete=off", () => {
  it("原生 Form 缺省关,显式值原样生效", async () => {
    view = await mount(<Form onSubmit={() => undefined}><Input data-test-id="name" /></Form>);
    expect(formAutocomplete()).toBe("off");
    await view.unmount();
    view = await mount(<Form onSubmit={() => undefined} autoComplete="on"><Input data-test-id="name" /></Form>);
    expect(formAutocomplete()).toBe("on");
  });

  it("antd Form(表单入口导出)缺省关,显式值原样生效,静态成员仍可用", async () => {
    view = await mount(<AntdForm><AntdForm.Item name="name"><FieldInput data-test-id="name" /></AntdForm.Item></AntdForm>);
    expect(formAutocomplete()).toBe("off");
    expect(typeof AntdForm.useForm).toBe("function");
    await view.unmount();
    view = await mount(<AntdForm autoComplete="on"><AntdForm.Item name="name"><FieldInput /></AntdForm.Item></AntdForm>);
    expect(formAutocomplete()).toBe("on");
  });

  it("antd Form 的 ref 穿过包装拿到表单实例", async () => {
    const ref = createRef<FormInstance & { nativeElement?: HTMLElement }>();
    view = await mount(<AntdForm ref={ref} initialValues={{ name: "甲" }}><AntdForm.Item name="name"><FieldInput /></AntdForm.Item></AntdForm>);
    expect(ref.current?.getFieldValue("name")).toBe("甲");
    expect(ref.current?.nativeElement).toBe(document.querySelector("form"));
  });
});

describe("输入层:表单外的文本输入缺省 autocomplete=off", () => {
  it("原生 Input / Textarea", async () => {
    view = await mount(<div><Input data-test-id="q" /><Textarea data-test-id="note" /></div>);
    expect(autocompleteOf("q")).toBe("off");
    expect(autocompleteOf("note")).toBe("off");
  });

  it("FieldInput / FieldTextArea / FieldInput.Search", async () => {
    view = await mount(
      <div>
        <FieldInput data-test-id="q" />
        <FieldTextArea data-test-id="note" />
        <FieldInput.Search data-test-id="search" />
      </div>,
    );
    expect(autocompleteOf("q")).toBe("off");
    expect(autocompleteOf("note")).toBe("off");
    expect(autocompleteOf("search")).toBe("off");
  });

  it("FieldAutoComplete 缺省 autocomplete=off,显式 autoComplete 优先", async () => {
    view = await mount(
      <div>
        <FieldAutoComplete testId="ac" options={["张工", "李工"]} />
        <FieldAutoComplete testId="ac-custom" options={["张工"]} autoComplete="name" />
      </div>,
    );
    expect(autocompleteOf("ac")).toBe("off");
    expect(autocompleteOf("ac-custom")).toBe("name");
  });

  it("其余文本输入适配件与原语(Select showSearch / EntityPicker / InputNumber / DatePicker / Mentions / Transfer / Search / Plate / PdfFind / QueryInput)缺省 autocomplete=off", async () => {
    const pdfInputRef = createRef<HTMLInputElement>();
    const emptyFind = {
      open: true,
      setOpen: () => undefined,
      query: "",
      setQuery: () => undefined,
      total: 0,
      index: 0,
      revealed: false,
      revealSeq: 0,
      searching: false,
      step: () => undefined,
      pageHits: () => [],
    };
    view = await mount(
      <div>
        <FieldSelect testId="sel" showSearch options={[{ value: "a", label: "甲" }]} />
        <FieldSelect testId="sel-custom" showSearch autoComplete="organization" options={[{ value: "a", label: "甲" }]} />
        <EntityPicker testId="ep" load={async (): Promise<{ id: string }[]> => []} getLabel={(item) => item.id} onChange={() => undefined} />
        <FieldTagInput testId="tag" />
        <FieldCascader testId="cas" showSearch options={[{ value: "a", label: "甲" }]} />
        <TreePicker testId="tree" data={[{ id: "1", name: "总公司" }]} getLabel={(node) => node.name} onChange={() => undefined} />
        <RegionCascader testId="region" />
        <FieldMentions testId="mentions" options={[{ value: "zhang", label: "张工" }]} />
        <FieldMentions testId="mentions-custom" autoComplete="on" options={[{ value: "zhang", label: "张工" }]} />
        <FieldTransfer testId="transfer" options={[{ key: "1", name: "甲" }]} />
        <FieldInputNumber testId="num" />
        <FieldInputNumber testId="num-custom" autoComplete="on" />
        <FieldDatePicker testId="date" />
        <SearchInput testId="si" />
        <PlateInput testId="plate" />
        <PdfFindBar labels={PDF_PREVIEW_LABEL_CATALOG["zh-CN"]} testId="pdf" find={emptyFind} inputRef={pdfInputRef} onClose={() => undefined} />
        <QueryInput testId="qi" fields={[]} value="" onSubmit={() => undefined} />
      </div>,
    );
    expect(autocompleteOf("sel")).toBe("off");
    expect(autocompleteOf("sel-custom")).toBe("organization");
    expect(autocompleteOf("ep")).toBe("off");
    expect(autocompleteOf("tag")).toBe("off");
    expect(autocompleteOf("cas")).toBe("off");
    expect(autocompleteOf("tree")).toBe("off");
    expect(autocompleteOf("region-province")).toBe("off");
    expect(autocompleteOf("mentions")).toBe("off");
    expect(autocompleteOf("mentions-custom")).toBe("on");
    expect(autocompleteOf("transfer")).toBe("off");
    expect(autocompleteOf("num")).toBe("off");
    expect(autocompleteOf("num-custom")).toBe("on");
    expect(autocompleteOf("date")).toBe("off");
    expect(autocompleteOf("si-input")).toBe("off");
    expect(autocompleteOf("plate")).toBe("off");
    expect(autocompleteOf("pdf-find-input")).toBe("off");
    expect(autocompleteOf("qi-input")).toBe("off");
  });

  it("定向同步:只改写组件自有的 combobox / Transfer 搜索框,不覆盖宿主 labelRender 里的自定义输入与密码框,且响应外层 autoComplete 变更", async () => {
    const labelRender = () => (
      <span>
        <input data-test-id="host-otp" autoComplete="one-time-code" readOnly value="" />
        <input data-test-id="host-pwd" type="password" autoComplete="current-password" readOnly value="" />
      </span>
    );
    const props = {
      testId: "sel-hosted",
      showSearch: true,
      value: "a",
      options: [{ value: "a", label: "甲" }],
      labelRender,
    };
    view = await mount(<FieldSelect {...props} />);
    const combo = () => document.querySelector<HTMLInputElement>('[data-test-id="sel-hosted"] input.ant-select-input[role="combobox"]');
    expect(combo()?.getAttribute("autocomplete")).toBe("off");
    expect(document.querySelector('[data-test-id="host-otp"]')?.getAttribute("autocomplete")).toBe("one-time-code");
    expect(document.querySelector('[data-test-id="host-pwd"]')?.getAttribute("autocomplete")).toBe("current-password");

    // 外层显式改为 organization:只更新 combobox,绝不碰宿主的 one-time-code 与 password。
    await view.rerender(<FieldSelect {...props} autoComplete="organization" />);
    expect(combo()?.getAttribute("autocomplete")).toBe("organization");
    expect(document.querySelector('[data-test-id="host-otp"]')?.getAttribute("autocomplete")).toBe("one-time-code");
    expect(document.querySelector('[data-test-id="host-pwd"]')?.getAttribute("autocomplete")).toBe("current-password");

    // 外层属性切回默认:combobox 回到 off,宿主输入仍原样保留。
    await view.rerender(<FieldSelect {...props} autoComplete={undefined} />);
    expect(combo()?.getAttribute("autocomplete")).toBe("off");
    expect(document.querySelector('[data-test-id="host-otp"]')?.getAttribute("autocomplete")).toBe("one-time-code");
    expect(document.querySelector('[data-test-id="host-pwd"]')?.getAttribute("autocomplete")).toBe("current-password");
  });
});

describe("输入层:嵌套组合框与自定义 antd prefixCls", () => {
  it("嵌套组合框:外层 FieldSelect 切换 autoComplete 时,内层嵌套的 FieldSelect 仍保留显式值", async () => {
    const renderNested = (outerAutoComplete?: string) => (
      <FieldSelect
        testId="sel-outer"
        showSearch
        value="a"
        autoComplete={outerAutoComplete}
        options={[{ value: "a", label: "甲" }]}
        labelRender={() => (
          <FieldSelect
            testId="sel-inner"
            showSearch
            autoComplete="one-time-code"
            options={[{ value: "x", label: "子项" }]}
          />
        )}
      />
    );
    const outerInput = () => {
      const inner = document.querySelector('[data-test-id="sel-inner"]');
      const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-test-id="sel-outer"] input[role="combobox"]'));
      return inputs.find((el) => !inner?.contains(el)) ?? null;
    };
    const innerInput = () => document.querySelector<HTMLInputElement>('[data-test-id="sel-inner"] input[role="combobox"]');

    view = await mount(renderNested(undefined));
    expect(outerInput()?.getAttribute("autocomplete")).toBe("off");
    expect(innerInput()?.getAttribute("autocomplete")).toBe("one-time-code");

    await view.rerender(renderNested("organization"));
    expect(outerInput()?.getAttribute("autocomplete")).toBe("organization");
    expect(innerInput()?.getAttribute("autocomplete")).toBe("one-time-code");

    await view.rerender(renderNested(undefined));
    expect(outerInput()?.getAttribute("autocomplete")).toBe("off");
    expect(innerInput()?.getAttribute("autocomplete")).toBe("one-time-code");
  });

  it("自定义 antd prefixCls:Select 与 Transfer 搜索框均正确同步默认 off 与显式值", async () => {
    view = await mount(
      <ConfigProvider prefixCls="demo">
        <div>
          <FieldSelect testId="demo-sel" showSearch options={[{ value: "a", label: "甲" }]} />
          <FieldSelect testId="demo-sel-custom" showSearch autoComplete="organization" options={[{ value: "a", label: "甲" }]} />
          <FieldAutoComplete testId="demo-ac" options={["张工"]} />
          <RegionCascader testId="demo-region" levels={3} />
          <FieldTransfer testId="demo-transfer" options={[{ key: "1", name: "甲" }]} />
        </div>
      </ConfigProvider>,
    );
    const demoSelInput = document.querySelector<HTMLInputElement>('[data-test-id="demo-sel"] input[role="combobox"]');
    const demoSelCustomInput = document.querySelector<HTMLInputElement>('[data-test-id="demo-sel-custom"] input[role="combobox"]');
    expect(demoSelInput?.className).toContain("demo-select-input");
    expect(demoSelInput?.getAttribute("autocomplete")).toBe("off");
    expect(demoSelCustomInput?.className).toContain("demo-select-input");
    expect(demoSelCustomInput?.getAttribute("autocomplete")).toBe("organization");
    expect(autocompleteOf("demo-ac")).toBe("off");
    expect(autocompleteOf("demo-region-province")).toBe("off");
    expect(autocompleteOf("demo-region-city")).toBe("off");
    expect(autocompleteOf("demo-region-county")).toBe("off");

    const transferInputs = Array.from(
      document.querySelectorAll<HTMLInputElement>('[data-test-id="demo-transfer"] input:not([type="checkbox"]):not([type="radio"])'),
    );
    expect(transferInputs).toHaveLength(2);
    expect(transferInputs.map((el) => el.getAttribute("autocomplete"))).toEqual(["off", "off"]);
  });

  it("共用绑定 hook 合并宿主 classNames.input、转发 ref 并在条件挂载时同步", async () => {
    const hostRef = createRef<GetRef<typeof Select>>();
    const regionRef = createRef<GetRef<typeof Select>>();
    function HostSelect() {
      const binding = useOwnedInputAutoComplete<GetRef<typeof Select>, { input: string; content: string }>({
        autoComplete: "organization",
        hostRef,
        classNames: { input: "host-input-cls", content: "host-content-cls" },
      });
      return <Select ref={binding.ref} classNames={binding.classNames} showSearch options={[{ value: "a", label: "甲" }]} data-test-id="hook-sel" />;
    }
    view = await mount(
      <div>
        <HostSelect />
        <RegionCascader testId="hook-region" levels={2} ref={regionRef} />
      </div>,
    );
    const hookInput = document.querySelector<HTMLInputElement>('[data-test-id="hook-sel"] input[role="combobox"]');
    expect(hookInput?.className).toContain("host-input-cls");
    expect(hookInput?.getAttribute("autocomplete")).toBe("organization");
    expect(hostRef.current?.nativeElement).toBe(document.querySelector('[data-test-id="hook-sel"]'));
    expect(regionRef.current?.nativeElement).toBe(document.querySelector('[data-test-id="hook-region-province"]'));

    await view.rerender(
      <div>
        <HostSelect />
        <RegionCascader testId="hook-region" levels={3} ref={regionRef} />
      </div>,
    );
    expect(autocompleteOf("hook-region-county")).toBe("off");
  });
});

describe("凭据输入保持浏览器行为", () => {
  it("显式 autoComplete 原样保留", async () => {
    view = await mount(
      <div>
        <Input data-test-id="user" autoComplete="username" />
        <Input data-test-id="otp" autoComplete="one-time-code" />
        <FieldInput data-test-id="field-user" autoComplete="username" />
        <FieldInput data-test-id="field-new" type="password" autoComplete="new-password" />
      </div>,
    );
    expect(autocompleteOf("user")).toBe("username");
    expect(autocompleteOf("otp")).toBe("one-time-code");
    expect(autocompleteOf("field-user")).toBe("username");
    expect(autocompleteOf("field-new")).toBe("new-password");
  });

  it("密码框不补 off", async () => {
    view = await mount(
      <div>
        <Input data-test-id="pwd" type="password" />
        <FieldInput data-test-id="field-pwd" type="password" />
        <FieldInput.Password data-test-id="field-password" />
      </div>,
    );
    expect(autocompleteOf("pwd")).toBeNull();
    expect(autocompleteOf("field-pwd")).toBeNull();
    expect(autocompleteOf("field-password")).toBeNull();
  });

  it("登录表面:用户名 / 密码 / 动态码各自声明用途", async () => {
    const { login } = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });
    const noop = () => undefined;
    view = await mount(
      <EnterpriseCredentialLoginSurface
        labels={login} username="" password="" totpCode="" oidcEnabled={false} oidcState="ready" busy={false}
        secondFactorMethods={["totp"]} activeMethod="totp" passkeyBusy={false} passkeySupported={false}
        onUsernameChange={noop} onPasswordChange={noop} onTotpCodeChange={noop} onMethodChange={noop}
        onOidcLogin={noop} onOidcRetry={noop} onPasskeyLogin={noop} onSubmit={noop}
      />,
    );
    expect(autocompleteOf("enterprise-login-page-username")).toBe("username");
    expect(autocompleteOf("enterprise-login-page-password")).toBe("current-password");
    expect(autocompleteOf("enterprise-login-page-totp")).toBe("one-time-code");
  });
});
