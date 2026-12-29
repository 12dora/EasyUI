/**
 * `easyui-doctor --suggest` 0.17 检测器用例:antd 新对照、FormField、手写校验表单、拉伸层、secondary。
 * 内存文件系统,每个规则正例与反例(误报防线)。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];
const V17 = { version: "0.17.0" };
const V16 = { version: "0.16.0" };

function suggest(sources, { version = "0.17.0" } = {}) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }) };
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: APPS });
}

function hits(checks, id) {
  return checks.filter((check) => check.id === id && check.status === "warn");
}

describe("suggest-antd-shell 0.17 对照", () => {
  it("新外壳件各报一条,入口按件而异;Radio.Group 按钮式点名 variant=button", () => {
    const code = [
      'import { Radio, Image, QRCode, Breadcrumb, Tour, Carousel, FloatButton, BackTop, Watermark, List } from "antd";',
      "export const A = () => <Radio.Group optionType=\"button\" options={opts} />;",
      "export const B = () => <Image.PreviewGroup><Image src={src} /></Image.PreviewGroup>;",
      "export const C = () => <QRCode value={v} />;",
      "export const D = () => <Breadcrumb items={items} />;",
      "export const E = () => <Tour steps={steps} />;",
      "export const F = () => <Carousel><div>1</div></Carousel>;",
      "export const G = () => <FloatButton onClick={go} />;",
      "export const H = () => <BackTop />;",
      "export const I = () => <Watermark content={name}>x</Watermark>;",
      "export const J = () => <List loadMore={more} dataSource={rows} />;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V17), "suggest-antd-shell");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([
      [2, 'import { ChoiceList } from "@easy-enterprise/ui/primitives";'],
      [3, 'import { ImagePreview } from "@easy-enterprise/ui/upload/preview";'],
      [4, 'import { QrCode } from "@easy-enterprise/ui/antd";'],
      [5, 'import { Breadcrumb } from "@easy-enterprise/ui/antd";'],
      [6, 'import { GuideTour } from "@easy-enterprise/ui/antd";'],
      [7, 'import { Carousel } from "@easy-enterprise/ui/antd";'],
      [8, 'import { FloatAction } from "@easy-enterprise/ui/antd";'],
      [9, 'import { BackToTop } from "@easy-enterprise/ui/antd";'],
      [10, 'import { EasyWatermark } from "@easy-enterprise/ui/watermark/react";'],
      [11, 'import { LoadMore } from "@easy-enterprise/ui/primitives";'],
    ]);
    expect(found[0]?.detail).toContain('variant="button"');
    expect(found.find((check) => check.line === 3)?.detail).not.toContain("Image src");
  });

  it("List 没有 loadMore、Radio.Group 内的 Radio、库低于 0.17 都不报", () => {
    const list = 'import { List } from "antd";\nexport const A = () => <List dataSource={rows} />;',
      nested = 'import { Radio } from "antd";\nexport const A = () => <Radio.Group><Radio value="a">A</Radio></Radio.Group>;',
      old = 'import { QRCode } from "antd";\nexport const A = () => <QRCode value={v} />;';
    expect(hits(suggest({ "a.tsx": list }, V17), "suggest-antd-shell")).toEqual([]);
    const group = hits(suggest({ "a.tsx": nested }, V17), "suggest-antd-shell");
    expect(group).toHaveLength(1);
    expect(group[0]?.replacement).toContain("ChoiceList");
    expect(hits(suggest({ "a.tsx": old }, V16), "suggest-antd-shell")).toEqual([]);
  });

  it("Tooltip / Popover 悬停非图标触发报 HoverCard;图标 Tooltip 仍是 InfoTooltip;截断全文优先 TruncatedText", () => {
    const hover = 'import { Tooltip } from "antd";\nexport const A = () => <Tooltip title={tip}><span>更多</span></Tooltip>;';
    const icon = 'import { Tooltip } from "antd";\nexport const A = () => <Tooltip title={tip}><Icon /></Tooltip>;';
    const pop = 'import { Popover } from "antd";\nexport const A = () => <Popover trigger="hover" content={body}><button>更多</button></Popover>;';
    const click = 'import { Popover } from "antd";\nexport const A = () => <Popover content={body}><a>?</a></Popover>;';
    const trunc = 'import { Tooltip } from "antd";\nexport const A = () => <Tooltip title={text}><span>{text}</span></Tooltip>;';
    const found = hits(
      suggest({ "h.tsx": hover, "i.tsx": icon, "p.tsx": pop, "c.tsx": click, "t.tsx": trunc }, V17),
      "suggest-antd-shell",
    );
    expect(found.map((check) => [check.file, check.replacement])).toEqual([
      ["apps/web/c.tsx", 'import { AnchoredPopover } from "@easy-enterprise/ui/primitives";'],
      ["apps/web/h.tsx", 'import { HoverCard } from "@easy-enterprise/ui/primitives";'],
      ["apps/web/i.tsx", 'import { InfoTooltip } from "@easy-enterprise/ui/primitives";'],
      ["apps/web/p.tsx", 'import { HoverCard } from "@easy-enterprise/ui/primitives";'],
      ["apps/web/t.tsx", 'import { TruncatedText } from "@easy-enterprise/ui/primitives";'],
    ]);
  });
});

describe("suggest-antd-field 0.17 对照与 FormField", () => {
  it("新输入件与 Select mode=tags 换成对应 Field*;tags 在 Form.Item 里也报", () => {
    const code = [
      'import { Select, TimePicker, AutoComplete, Slider, ColorPicker, Transfer, DatePicker } from "antd";',
      "export const A = () => <Select mode=\"tags\" />;",
      "export const B = () => <TimePicker />;",
      "export const C = () => <AutoComplete options={opts} />;",
      "export const D = () => <Slider />;",
      "export const E = () => <ColorPicker />;",
      "export const F = () => <Transfer dataSource={data} />;",
      "export const G = () => <DatePicker.TimePicker />;",
      "export const H = () => <Select options={opts} />;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V17), "suggest-antd-field");
    const adapters = found.map((check) => /`(Field[\w.]+)`/.exec(check.detail)?.[1]);
    expect(adapters).toEqual([
      "FieldTagInput",
      "FieldTimePicker",
      "FieldAutoComplete",
      "FieldSlider",
      "FieldColorPicker",
      "FieldTransfer",
      "FieldTimePicker",
      "FieldSelect",
    ]);
    const tagged = 'import { Form, Select } from "antd";\nexport const A = () => <Form.Item name="tags"><Select mode="tags" /></Form.Item>;';
    expect(hits(suggest({ "a.tsx": tagged }, V17), "suggest-antd-field")[0]?.detail).toContain("FieldTagInput");
    expect(hits(suggest({ "a.tsx": code }, V16), "suggest-antd-field").map((check) => /`(Field[\w.]+)`/.exec(check.detail)?.[1])).toEqual(["FieldSelect", "FieldSelect"]);
  });

  it("Form.Item 内叠用库 Field 报 FormField;单独 Form.Item 或单独 Field 不报", () => {
    const wired = [
      'import { Form } from "antd";',
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export const A = () => <Form.Item name=\"a\"><Field label=\"名称\"><input /></Field></Form.Item>;",
    ].join("\n");
    const wrap = [
      'import { Form } from "antd";',
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export const D = () => <Field label=\"名称\"><Form.Item name=\"a\"><input /></Form.Item></Field>;",
    ].join("\n");
    const onlyItem = 'import { Form } from "antd";\nexport const B = () => <Form.Item name="a"><input /></Form.Item>;';
    const onlyField = 'import { Field } from "@easy-enterprise/ui/primitives";\nexport const C = () => <Field label="名称"><input /></Field>;';
    const found = suggest({ "a.tsx": wired, "b.tsx": onlyItem, "c.tsx": onlyField, "d.tsx": wrap }, V17);
    expect(hits(found, "suggest-antd-field").map((check) => [check.file, check.replacement])).toEqual([
      ["apps/web/a.tsx", 'import { FormField } from "@easy-enterprise/ui/antd";'],
      ["apps/web/d.tsx", 'import { FormField } from "@easy-enterprise/ui/antd";'],
    ]);
    expect(hits(found, "suggest-antd-field")[0]?.detail).toContain("FormField");
    expect(hits(found, "suggest-antd-field")[0]?.fix).not.toContain("改成 `<Field label help>`");
  });
});

describe("suggest-form-engine", () => {
  it("错误映射 useState + 手动必填 + Field 报迁到 antd Form + FormField", () => {
    const code = [
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export function CreateForm() {",
      "  const [errors, setErrors] = useState({});",
      "  const [name, setName] = useState(\"\");",
      "  function submit() { if (!name) setErrors({ name: \"必填\" }); }",
      "  return <Field label=\"名称\" error={errors.name}><input value={name} /></Field>;",
      "}",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V17), "suggest-form-engine");
    expect(found).toHaveLength(1);
    expect(found[0]?.line).toBe(2);
    expect(found[0]?.replacement).toBe('import { FormField } from "@easy-enterprise/ui/antd";');
    expect(found[0]?.fix).toContain("antd `Form`");
    expect(found[0]?.fix).not.toContain("离开 antd Form");
  });

  it("简单受控输入、只有错误展示、已在 antd Form 里的都不报;库低于 0.17 跳过", () => {
    const controlled = [
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export function Edit() {",
      "  const [name, setName] = useState(\"\");",
      "  return <Field label=\"名称\"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>;",
      "}",
    ].join("\n");
    const display = [
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export function Show() {",
      "  const [errors, setErrors] = useState({});",
      "  return <Field error={errors.name}><input /></Field>;",
      "}",
    ].join("\n");
    const antd = [
      'import { Form } from "antd";',
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export function Already() {",
      "  const [errors, setErrors] = useState({});",
      "  const [name, setName] = useState(\"\");",
      "  function submit() { if (!name) setErrors({ name: \"必填\" }); }",
      "  return <Form><Field label=\"名称\" error={errors.name}><input /></Field></Form>;",
      "}",
    ].join("\n");
    const positive = [
      'import { Field } from "@easy-enterprise/ui/primitives";',
      "export function CreateForm() {",
      "  const [errors, setErrors] = useState({});",
      "  const [name, setName] = useState(\"\");",
      "  function submit() { if (!name) setErrors({ name: \"必填\" }); }",
      "  return <Field label=\"名称\" error={errors.name}><input value={name} /></Field>;",
      "}",
    ].join("\n");
    expect(hits(suggest({ "a.tsx": controlled, "b.tsx": display, "c.tsx": antd }, V17), "suggest-form-engine")).toEqual([]);
    expect(hits(suggest({ "a.tsx": positive }, V16), "suggest-form-engine")).toEqual([]);
  });
});

describe("suggest-stretched-layer", () => {
  it("链接上的 after/before 拉伸层报 Card href / CardTitleLink", () => {
    const after = "export const A = ({ href, name }) => <h3><a href={href} className=\"after:absolute after:inset-0\">{name}</a></h3>;";
    const before = "export const B = ({ href, name }) => <Link href={href} className=\"before:absolute before:inset-0\">{name}</Link>;";
    const found = hits(suggest({ "a.tsx": after, "b.tsx": before }, V16), "suggest-stretched-layer");
    expect(found.map((check) => check.replacement)).toEqual([
      'import { Card, CardTitleLink } from "@easy-enterprise/ui/primitives";',
      'import { Card, CardTitleLink } from "@easy-enterprise/ui/primitives";',
    ]);
  });

  it("只有 after:absolute、CardTitleLink、库低于 0.16 都不报", () => {
    const partial = "export const A = ({ href, name }) => <a href={href} className=\"after:absolute after:top-0\">{name}</a>;";
    const own = 'import { CardTitleLink } from "@easy-enterprise/ui/primitives";\nexport const A = () => <CardTitleLink>标题</CardTitleLink>;';
    const stretch = "export const A = ({ href, name }) => <a href={href} className=\"after:absolute after:inset-0\">{name}</a>;";
    expect(hits(suggest({ "a.tsx": partial, "b.tsx": own }, V16), "suggest-stretched-layer")).toEqual([]);
    expect(hits(suggest({ "a.tsx": stretch }, { version: "0.15.0" }), "suggest-stretched-layer")).toEqual([]);
  });
});

describe("suggest-secondary-variant", () => {
  it("variant=secondary 给核对提示;outline / 低于 0.17 不报", () => {
    const code = [
      "export const A = () => <Button variant=\"secondary\">草稿</Button>;",
      "export const B = () => <Button variant=\"outline\">取消</Button>;",
      "export const C = () => <Button variant={\"secondary\"}>保存</Button>;",
    ].join("\n");
    const found = hits(suggest({ "a.tsx": code }, V17), "suggest-secondary-variant");
    expect(found.map((check) => check.line)).toEqual([1, 3]);
    expect(found[0]?.detail).toBe("review: secondary is now the accent wash (one per region)");
    expect(hits(suggest({ "a.tsx": code }, V16), "suggest-secondary-variant")).toEqual([]);
  });
});
