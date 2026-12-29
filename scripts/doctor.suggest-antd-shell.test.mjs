/**
 * `easyui-doctor --suggest` 的 antd 外壳件检测器用例(suggest-antd-shell / suggest-antd-field):内存文件系统,正例与反例(误报防线)。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];

/** sources 的键相对 apps/web。 */
function suggest(sources, { version = "0.14.0" } = {}) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }) };
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: APPS });
}

function hits(checks, id) {
  return checks.filter((check) => check.id === id && check.status === "warn");
}

const V14 = { version: "0.14.0" };
const ANTD = 'import { Drawer, Descriptions, Segmented, Tabs, Popconfirm, Collapse } from "antd";';

describe("suggest-antd-shell", () => {

  it("antd 外壳件各报一条,带库里的对应件、行号与导入语句", () => {
    const code = [
      ANTD,
      "export const A = () => <Drawer open onClose={close}><p>x</p></Drawer>;",
      "export const B = () => <Descriptions items={items} />;",
      "export const C = () => <Segmented options={['a', 'b']} />;",
      "export const D = () => <Tabs items={tabs} />;",
      "export const E = () => <Popconfirm title='删除?'><a>删</a></Popconfirm>;",
      "export const F = () => <Collapse items={panels} />;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V14), "suggest-antd-shell");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([
      [2, 'import { SlideOver } from "@easy-enterprise/ui/primitives";'],
      [3, 'import { DescriptionList } from "@easy-enterprise/ui/primitives";'],
      [4, 'import { SegmentedToggle } from "@easy-enterprise/ui/primitives";'],
      [5, 'import { TabList } from "@easy-enterprise/ui/primitives";'],
      [6, 'import { ConfirmAction } from "@easy-enterprise/ui/primitives";'],
      [7, 'import { CollapseReveal } from "@easy-enterprise/ui/primitives";'],
    ]);
    expect(found[0]?.detail).toContain("SlideOver");
    expect(found[0]?.fix).toContain("easyui-suggest-ignore suggest-antd-shell");
  });

  it("别名导入照认;子成员、库自己的同名件、本地同名组件、测试文件都不报", () => {
    const aliased = 'import { Tabs as AntTabs } from "antd";\nexport const A = () => <AntTabs items={tabs} />;';
    const members = `${ANTD}\nexport const A = () => <Collapse.Panel key="1">x</Collapse.Panel>;\nexport const B = () => <Descriptions.Item label="a">b</Descriptions.Item>;`;
    const library = 'import { TabList } from "@easy-enterprise/ui/primitives";\nexport const A = () => <TabList tabs={tabs} />;';
    const local = 'import { Tabs } from "./tabs";\nexport const A = () => <Tabs items={tabs} />;';
    const test = `${ANTD}\nexport const A = () => <Drawer open />;`;
    const found = suggest({ "a.tsx": aliased, "b.tsx": members, "c.tsx": library, "d.tsx": local, "e.test.tsx": test }, V14);
    expect(hits(found, "suggest-antd-shell").map((check) => check.file)).toEqual(["apps/web/a.tsx"]);
  });

  it("豁免注释:同一行或上一行;可限定检测项 id", () => {
    const code = [
      'import { Drawer, Tabs, Input } from "antd";',
      "// easyui-suggest-ignore",
      "export const A = () => <Drawer open />;",
      "export const B = () => <Tabs items={tabs} />; // easyui-suggest-ignore suggest-antd-shell",
      "export const C = () => <div>{/* easyui-suggest-ignore suggest-antd-field */}<Input /></div>;",
      "export const D = () => <div>{/* easyui-suggest-ignore suggest-antd-shell */}<Input /></div>;",
    ].join("\n");
    const found = suggest({ "a.tsx": code }, V14);
    expect(hits(found, "suggest-antd-shell")).toEqual([]);
    expect(hits(found, "suggest-antd-field").map((check) => check.line)).toEqual([6]);
  });

  it("库版本低于对应件首次出现的版本不报(Descriptions 要 0.14)", () => {
    const code = 'import { Descriptions, Tabs } from "antd";\nexport const A = () => <><Descriptions items={items} /><Tabs items={tabs} /></>;';
    const found = suggest({ "a.tsx": code }, { version: "0.13.0" });
    expect(hits(found, "suggest-antd-shell").map((check) => check.line)).toEqual([2]);
    expect(hits(found, "suggest-antd-shell")).toHaveLength(1);
    expect(hits(found, "suggest-antd-shell")[0]?.detail).toContain("TabList");
  });

});

describe("suggest-antd-shell: Modal / Table / Popover / Tooltip / TreeSelect", () => {
  it("Modal / Table / Popover / Tooltip / TreeSelect 各报一条,库入口按件而异", () => {
    const code = [
      'import { Modal, Table, Popover, Tooltip, TreeSelect } from "antd";',
      "export const A = () => <Modal open onOk={ok}>x</Modal>;",
      "export const B = () => <Table dataSource={rows} columns={cols} />;",
      "export const C = () => <Popover content={body}><a>?</a></Popover>;",
      "export const D = () => <Tooltip title={tip}><Icon /></Tooltip>;",
      "export const E = () => <TreeSelect treeData={tree} />;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, { version: "0.14.0" }), "suggest-antd-shell");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([
      [2, 'import { Dialog } from "@easy-enterprise/ui/primitives";'],
      [3, 'import { ClientTable, DataTable } from "@easy-enterprise/ui/table";'],
      [4, 'import { AnchoredPopover } from "@easy-enterprise/ui/primitives";'],
      [5, 'import { InfoTooltip } from "@easy-enterprise/ui/primitives";'],
      [6, 'import { TreePicker } from "@easy-enterprise/ui/antd";'],
    ]);
    expect(found[0]?.fix).toContain("DialogFormActions");
    expect(found[1]?.fix).toContain('mobile="table"');
    expect(found[4]?.fix).toContain("defaultExpandLevel");
  });

  it("Table 按同文件用法点名 DataTable(URL 查询)或 ClientTable(内存分页)", () => {
    const head = 'import { Table } from "antd";';
    const query = `${head}\nconst q = useTableQuery();\nexport const A = () => <Table columns={cols} />;`;
    const client = `${head}\nconst p = clientPagination(table);\nexport const A = () => <Table columns={cols} pagination={p} />;`;
    const found = hits(suggest({ "q.tsx": query, "c.tsx": client }, V14), "suggest-antd-shell");
    expect(found.map((check) => check.replacement)).toEqual([
      'import { ClientTable } from "@easy-enterprise/ui/table";',
      'import { DataTable } from "@easy-enterprise/ui/table";',
    ]);
    expect(found[0]?.detail).toContain("内存");
    expect(found[1]?.detail).toContain("URL 查询");
    expect(found[0]?.fix).toContain('mobile="table"');
    expect(found[1]?.fix).not.toContain("mobile");
    const both = hits(suggest({ "b.tsx": `${head}\nexport const A = () => <Table columns={cols} />;` }, V14), "suggest-antd-shell");
    expect(both[0]?.fix).toContain('mobile="table"');
  });

  it("Tooltip 的标题就是唯一文本时报 TruncatedText;标题与内容不同、库低于 0.14 仍报 InfoTooltip", () => {
    const same = 'import { Tooltip } from "antd";\nexport const A = () => <Tooltip title={text}><span>{text}</span></Tooltip>;';
    const literal = 'import { Tooltip } from "antd";\nexport const A = () => <Tooltip title="长文本">长文本</Tooltip>;';
    const other = 'import { Tooltip } from "antd";\nexport const A = () => <Tooltip title={tip}><span>{text}</span></Tooltip>;';
    const found = hits(suggest({ "a.tsx": same, "b.tsx": literal, "c.tsx": other }, V14), "suggest-antd-shell");
    expect(found.map((check) => check.replacement)).toEqual([
      'import { TruncatedText } from "@easy-enterprise/ui/primitives";',
      'import { TruncatedText } from "@easy-enterprise/ui/primitives";',
      'import { InfoTooltip } from "@easy-enterprise/ui/primitives";',
    ]);
    expect(found[0]?.detail).toContain("TruncatedText");
    const old = hits(suggest({ "a.tsx": same }, { version: "0.13.0" }), "suggest-antd-shell");
    expect(old.map((check) => check.replacement)).toEqual(['import { InfoTooltip } from "@easy-enterprise/ui/primitives";']);
  });

  it("新增的件按首次出现的库版本关(0.13 报 Tooltip 不报 TreeSelect);App 与测试文件里的 Table 不报", () => {
    const code = 'import { Tooltip, TreeSelect, App } from "antd";\nexport const A = () => <><Tooltip title={tip}><i /></Tooltip><TreeSelect /><App /></>;';
    const table = 'import { Table } from "antd";\nexport const A = () => <Table columns={cols} />;';
    const found = suggest({ "a.tsx": code, "b.test.tsx": table }, { version: "0.13.0" });
    expect(hits(found, "suggest-antd-shell").map((check) => check.line)).toEqual([2]);
    expect(hits(found, "suggest-antd-shell")[0]?.replacement).toContain("InfoTooltip");
  });

  it("豁免注释对新增的件同样有效(禁用按钮外的 Tooltip)", () => {
    const code = [
      'import { Modal, Tooltip } from "antd";',
      "// easyui-suggest-ignore suggest-antd-shell",
      "export const A = () => <Modal open>x</Modal>;",
      "export const B = () => <Tooltip title={why}><span><button disabled /></span></Tooltip>; // easyui-suggest-ignore",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }, V14), "suggest-antd-shell")).toEqual([]);
  });
});

describe("suggest-antd-field", () => {
  it("页面里直接用的 antd 输入件换 Field* 适配件;子成员映射到对应适配件", () => {
    const code = [
      'import { Input, InputNumber, Select, DatePicker } from "antd";',
      "export const A = () => <Input value={v} />;",
      "export const B = () => <Input.TextArea rows={3} />;",
      "export const C = () => <InputNumber min={0} />;",
      "export const D = () => <Select options={opts}></Select>;",
      "export const E = () => <DatePicker />;",
      "export const F = () => <DatePicker.RangePicker />;",
      "export const G = () => <Input.Password />;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V14), "suggest-antd-field");
    const adapters = found.map((check) => /`(Field[\w.]+)`/.exec(check.detail)?.[1]);
    expect(adapters).toEqual(["FieldInput", "FieldTextArea", "FieldInputNumber", "FieldSelect", "FieldDatePicker", "FieldRangePicker", "FieldInput.Password"]);
    expect(found[1]?.replacement).toBe('import { FieldTextArea } from "@easy-enterprise/ui/antd";');
    expect(found[6]?.replacement).toBe('import { FieldInput } from "@easy-enterprise/ui/antd";');
    expect(found.map((check) => check.line)).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it("已是 Field* 适配件、Select.Option、antd Form.Item 里的输入件、非 antd 的 Input 都不报", () => {
    const adapters = 'import { FieldInput, FieldSelect } from "@easy-enterprise/ui/antd";\nexport const A = () => <><FieldInput /><FieldSelect /></>;';
    const options = 'import { Select } from "antd";\nexport const B = () => <FieldSelect><Select.Option value="a">A</Select.Option></FieldSelect>;';
    const formItem = 'import { Form, Input } from "antd";\nexport const C = () => <Form.Item name="a"><Input /></Form.Item>;';
    const local = 'import { Input } from "./input";\nexport const D = () => <Input />;';
    const found = suggest({ "a.tsx": adapters, "b.tsx": options, "c.tsx": formItem, "d.tsx": local }, V14);
    expect(hits(found, "suggest-antd-field")).toEqual([]);
  });

  it("antd Form.Item 里的 Segmented / Switch 报 FieldSegmented / FieldSwitch,不再按外壳件报;Form.Item 外照旧报外壳件", () => {
    const code = [
      'import { Form, Segmented, Switch } from "antd";',
      "export const A = () => <Form.Item name=\"dir\"><Segmented options={opts} /></Form.Item>;",
      "export const B = () => <Form.Item name=\"on\" valuePropName=\"checked\"><Switch /></Form.Item>;",
      "export const C = () => <Segmented options={opts} />;",
      "export const D = () => <Switch checked={on} onChange={setOn} />;",
    ].join("\n");
    const found = suggest({ "a.tsx": code }, { version: "0.15.0" });
    const field = hits(found, "suggest-antd-field");
    expect(field.map((check) => [check.line, check.replacement])).toEqual([
      [2, 'import { FieldSegmented } from "@easy-enterprise/ui/antd";'],
      [3, 'import { FieldSwitch } from "@easy-enterprise/ui/antd";'],
    ]);
    expect(field[0]?.detail).toContain("Form.Item");
    expect(field[0]?.fix).toContain("value / onChange 由 Form.Item 注入");
    expect(hits(found, "suggest-antd-shell").map((check) => [check.line, check.replacement])).toEqual([
      [4, 'import { SegmentedToggle } from "@easy-enterprise/ui/primitives";'],
      [5, 'import { Switch } from "@easy-enterprise/ui/primitives";'],
    ]);
  });

  it("库低于 0.15(没有 FieldSegmented / FieldSwitch)时 Form.Item 里的 Segmented / Switch 两条检测都不报", () => {
    const code = 'import { Form, Segmented, Switch } from "antd";\nexport const A = () => <Form.Item name="a"><Segmented options={opts} /><Switch /></Form.Item>;';
    const found = suggest({ "a.tsx": code }, V14);
    expect(hits(found, "suggest-antd-field")).toEqual([]);
    expect(hits(found, "suggest-antd-shell")).toEqual([]);
  });

  it("antd Form.Item 的 tooltip 属性报 suggest-antd-field(FormField help),不按外壳件报;没有 tooltip、豁免、库低于 0.17 不报", () => {
    const code = [
      'import { Form } from "antd";',
      "export const A = () => <Form.Item label=\"额度\" tooltip=\"说明\" name=\"a\"><X /></Form.Item>;",
      "export const B = () => <Form.Item label=\"额度\" name=\"b\"><X /></Form.Item>;",
      "// easyui-suggest-ignore suggest-antd-field",
      "export const C = () => <Form.Item tooltip={{ title: t }} name=\"c\"><X /></Form.Item>;",
      "export const D = () => <Form.Item tooltip={tip} name=\"d\" />;",
    ].join("\n");
    const found = suggest({ "a.tsx": code }, { version: "0.17.0" });
    expect(hits(found, "suggest-antd-field").map((check) => [check.line, check.replacement])).toEqual([
      [2, 'import { FormField } from "@easy-enterprise/ui/antd";'],
      [6, 'import { FormField } from "@easy-enterprise/ui/antd";'],
    ]);
    expect(hits(found, "suggest-antd-field")[0]?.fix).toContain("FormField");
    expect(hits(found, "suggest-antd-field")[0]?.fix).toContain("help");
    expect(hits(found, "suggest-antd-field")[0]?.detail).not.toContain("`Field` 有 `help`");
    expect(hits(found, "suggest-antd-shell")).toEqual([]);
    expect(hits(suggest({ "a.tsx": code }, V14), "suggest-antd-field")).toEqual([]);
    expect(hits(suggest({ "a.tsx": code }, { version: "0.12.0" }), "suggest-antd-field")).toEqual([]);
  });
});

describe("suggest-antd-field: Checkbox", () => {
  it("Form.Item / FormField 里 valuePropName=checked 的 Checkbox 报 FieldCheckbox,Checkbox.Group 报 FieldCheckboxGroup", () => {
    const code = [
      'import { Form, Checkbox } from "antd";',
      'import { FormField } from "@easy-enterprise/ui/antd";',
      "export const A = () => <Form.Item name=\"on\" valuePropName=\"checked\"><Checkbox /></Form.Item>;",
      "export const B = () => <FormField name=\"ok\" valuePropName=\"checked\"><Checkbox /></FormField>;",
      "export const C = () => <Form.Item name=\"roles\"><Checkbox.Group options={opts} /></Form.Item>;",
      "export const D = () => <FormField name=\"flags\"><Checkbox.Group options={opts} /></FormField>;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, { version: "0.18.0" }), "suggest-antd-field");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([
      [3, 'import { FieldCheckbox } from "@easy-enterprise/ui/antd";'],
      [4, 'import { FieldCheckbox } from "@easy-enterprise/ui/antd";'],
      [5, 'import { FieldCheckboxGroup } from "@easy-enterprise/ui/antd";'],
      [6, 'import { FieldCheckboxGroup } from "@easy-enterprise/ui/antd";'],
    ]);
    expect(found[0]?.detail).toContain("Form.Item");
    expect(found[0]?.fix).toContain("value / onChange 由 Form.Item 注入");
  });

  it("无 valuePropName 的 Checkbox、表单外的 Checkbox / Group、库低于 0.18 都不报", () => {
    const code = [
      'import { Form, Checkbox } from "antd";',
      'import { FormField } from "@easy-enterprise/ui/antd";',
      "export const A = () => <Form.Item name=\"on\"><Checkbox /></Form.Item>;",
      "export const B = () => <Checkbox checked={on} />;",
      "export const C = () => <Checkbox.Group options={opts} />;",
      "export const D = () => <FormField name=\"ok\"><Checkbox /></FormField>;",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": code }, { version: "0.18.0" }), "suggest-antd-field")).toEqual([]);
    const hit = [
      'import { Form, Checkbox } from "antd";',
      "export const A = () => <Form.Item name=\"on\" valuePropName=\"checked\"><Checkbox /></Form.Item>;",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": hit }, { version: "0.17.0" }), "suggest-antd-field")).toEqual([]);
  });
});
